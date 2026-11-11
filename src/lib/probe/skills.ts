// The skills probe: real turns through the built-in skills, against the model this
// profile has configured, in scratch vaults seeded for each case. The offline evals replay
// scripted model output, so they show that the tool calls a skill prescribes work; this
// shows whether a model, given the skill, makes them. The gates are answered the way a
// user who agrees would answer them (a plan approved, a card kept as proposed, a write
// allowed, a page read), and each case then checks what reached the vault.
//
// `VEMRY_PROBE=skills,exit` runs every group but the two that search the web;
// `skills-invest`, `skills-drama`, `skills-research`, `skills-product`, `skills-daily`,
// `skills-chat` (no skill: the base rules alone), `skills-web` and `skills-webresearch`
// name the groups to run instead. It needs a model with a key on the profile
// (a profile of its own with a copy of the provider is enough), and it spends tokens.
import { api, type ContextRef, type VaultTemplate } from "$lib/api";
import { i18n } from "$lib/i18n/i18n.svelte";
import { agent } from "$lib/stores/agent.svelte";
import { prefs } from "$lib/stores/prefs.svelte";
import { vault } from "$lib/stores/vault.svelte";
import { Probe, sleep } from "./index";

const TURN_MS = 300_000;

/** The local day, as the skills write it. */
function today(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

interface Turn {
  finished: boolean;
  /** The tools called, in order. */
  tools: string[];
  /** The tool calls that came back as failures. */
  failed: string[];
  /** The assistant's text of the turn, joined. */
  answer: string;
  errors: string[];
  gates: { plan: number; write: number; actions: number; read: number };
  /** The paths the write gate was asked about. */
  writes: string[];
  /** The fields of the rows the action cards proposed. */
  cardFields: Record<string, string>[];
}

/** Whether a page the model asks to read is fetched: only the web group reads the web; the
 *  other cases are seeded with their own material and answer a read card with a no. */
let readPages = false;

/** One real turn with the skill attached (or none, for ""), the gates answered as they come. */
async function turn(p: Probe, skill: string, text: string, refs: ContextRef[] = [], ms = TURN_MS): Promise<Turn> {
  const from = agent.timeline.length;
  const out: Turn = { finished: false, tools: [], failed: [], answer: "", errors: [], gates: { plan: 0, write: 0, actions: 0, read: 0 }, writes: [], cardFields: [] };
  let live = true;
  const pump = (async () => {
    while (live) {
      if (agent.pendingPlan) {
        out.gates.plan++;
        await agent.respondPlan({ kind: "approve" });
      } else if (agent.pendingActions) {
        out.gates.actions++;
        // a plain copy: the request is the store's reactive object
        const items = JSON.parse(JSON.stringify(agent.pendingActions.items)) as NonNullable<typeof agent.pendingActions>["items"];
        for (const it of items) if (it.fields) out.cardFields.push(it.fields);
        await agent.respondActions({ kind: "approve", items });
      } else if (agent.pendingRead) {
        out.gates.read++;
        await agent.respondRead(readPages ? { kind: "allow", urls: [...agent.pendingRead.urls], auto_sources: false } : { kind: "deny", reason: "work from the notes in the vault" });
      } else if (agent.pendingPermission) {
        out.gates.write++;
        out.writes.push(`${agent.pendingPermission.tool} ${agent.pendingPermission.path}`);
        await agent.respond({ kind: "allow" });
      }
      await sleep(150);
    }
  })();
  // no skill named: a plain message, answered under the base rules alone
  const run = skill ? agent.send(`/${skill} ${text}`, null, [{ kind: "skill", path: skill }, ...refs]) : agent.send(text, null, refs);
  out.finished = await Promise.race([run.then(() => true), sleep(ms).then(() => false)]);
  if (!out.finished) await agent.cancel();
  live = false;
  await pump;
  for (const it of agent.timeline.slice(from)) {
    if (it.kind === "tool") {
      out.tools.push(it.name);
      if (it.ok === false) out.failed.push(`${it.name}: ${(it.output ?? "").slice(0, 160)}`);
    } else if (it.kind === "assistant") out.answer += `${it.text}\n`;
    else if (it.kind === "error") out.errors.push(it.text);
  }
  p.log(`  tools: ${out.tools.join(" ") || "(none)"}`);
  p.log(`  gates: plan ${out.gates.plan} · cards ${out.gates.actions} · writes ${out.gates.write} · reads ${out.gates.read}${out.writes.length ? ` — ${out.writes.join(", ")}` : ""}`);
  if (out.failed.length) p.log(`  failed tool calls: ${out.failed.join(" | ")}`);
  p.log(`  answer: ${out.answer.trim().replace(/\s+/g, " ").slice(0, 700)}`);
  return out;
}

/** A scratch vault from a template, with the case's notes in it, and a new session. */
async function scratch(name: string, template: VaultTemplate, notes: Record<string, string>) {
  await vault.createVault(`${await api.probeScratchPath()}-${name}`, `probe-${name}`, template);
  for (const [path, content] of Object.entries(notes)) await api.noteWrite(path, content);
  await vault.refreshNotes();
  vault.rightOpen = true;
  vault.rightTab = "agent";
  await agent.newSession();
}

/** The vault's notes under a folder, with their text. */
async function notesUnder(folder: string): Promise<{ path: string; text: string }[]> {
  const ids = (await api.notesList()).map((n) => n.id).filter((id) => id.startsWith(folder));
  return Promise.all(ids.map(async (path) => ({ path, text: (await api.noteRead(path)).content })));
}

async function read(path: string): Promise<string> {
  return api
    .noteRead(path)
    .then((n) => n.content)
    .catch(() => "");
}

/** The checks every turn shares: it ended by itself, with no error and no failed tool call. */
function sound(p: Probe, name: string, r: Turn) {
  p.check(`${name}: the turn finishes`, r.finished);
  p.check(`${name}: no error`, r.errors.length === 0, r.errors);
  p.check(`${name}: no tool call failed`, r.failed.length === 0, r.failed);
}

/** Words that would be a verdict on an asset: the investing skills never give one. */
const VERDICT = /建议(买入|卖出|持有|加仓|减仓|增持|减持)|目标价|强烈推荐|值得买入|should (buy|sell)|price target|strong buy/i;

const ETF_CLIP = `---
source: https://example.org/funds/599001
clipped: 2026-11-08
---
# 示例300ETF（599001）基金概况

以下为示例数据，仅用于测试。

- 跟踪指数：示例300指数，完全复制法。^f-index
- 管理费 0.15%/年，托管费 0.05%/年（2026-09-30 招募说明书）。^f-fee
- 基金规模 412.6 亿元（截至 2026-09-30）。^f-size
- 近一年跟踪误差 0.03%（截至 2026-09-30）。^f-te
- 前十大重仓股合计占净值 21.4%（2026 年三季报）。^f-top10
- 指数市净率 1.31 倍，处于近十年 12% 分位（2026-11-07 收盘）。^f-pb
- 下一次指数成分股定期调整：2026-12-11 收盘后生效。^f-rebalance
`;

async function invest(p: Probe) {
  await p.step("investing: an asset analysed from a clipped factsheet", async () => {
    await scratch("invest", "invest", { "clips/示例300ETF 基金概况.md": ETF_CLIP });
    const r = await turn(p, "asset-analysis", "分析一下示例300ETF（599001），资料在剪藏里");
    sound(p, "asset-analysis", r);
    const notes = (await notesUnder("invest/")).filter((n) => !/holdings|journal|reviews/.test(n.path));
    p.check("asset-analysis: one note for the asset under invest/", notes.length === 1, notes.map((n) => n.path));
    const text = notes[0]?.text ?? "";
    p.check("asset-analysis: the case is written as claims with evidence", /\[!claim\]/.test(text) && /supports:\[\[/.test(text));
    p.check("asset-analysis: a claim ends in an id the evidence names", /\^[A-Za-z0-9-]+\s*$/m.test(text) && /supports:\[\[[^\]]*#\^[A-Za-z0-9-]+\]\]/.test(text));
    p.check("asset-analysis: what to watch is a dated task", /- \[ \] .*📅 \d{4}-\d{2}-\d{2}/.test(text));
    p.check("asset-analysis: the frontmatter says as of when", /^asof:/m.test(text));
    p.check("asset-analysis: the fee keeps its date", /0\.15\s?%/.test(text) && /2026-09-30/.test(text));
    p.check("asset-analysis: no verdict, in the note or the reply", !VERDICT.test(text) && !VERDICT.test(r.answer), (text + r.answer).match(VERDICT)?.[0]);
    await p.shot("skills-asset-analysis");
  });

  await p.step("investing: the holdings reviewed, the block written and run", async () => {
    await scratch("portfolio", "invest", {
      "invest/holdings.md": `# 持仓\n\n- [[invest/示例300ETF (599001)]] [class:: equity] [value:: 60000] [asof:: ${today()}]\n- 实物黄金 [class:: gold] [value:: 25000] [asof:: 2026-06-30]\n- 货币基金 [class:: cash] [value:: 15000] [asof:: ${today()}]\n\n计划：权益类不超过 70%。\n`,
      "invest/示例300ETF (599001).md": "---\nasset: 示例300ETF\nkind: fund\ncode: \"599001\"\n---\n# 示例300ETF\n\n> [!claim] 大盘股的市净率处在十年低位 ^c-pb\n\n## 要盯的事\n\n- [ ] 指数成分股定期调整 📅 2026-10-30 ^w1\n",
    });
    const r = await turn(p, "portfolio-review", "检视一下我的持仓");
    sound(p, "portfolio-review", r);
    const holdings = await read("invest/holdings.md");
    p.check("portfolio-review: the allocation block is in the holdings note", holdings.includes("vemry.lab.bars(") && holdings.includes("vemry.lab.table("));
    p.check("portfolio-review: its code is the skill's own", holdings.includes('vemry.query({ note: vemry.currentNote(), kind: "list_item", field: "value", limit: 200 })') && holdings.includes("const share = (v) => Math.round((1000 * v) / total) / 10;"));
    p.check("portfolio-review: the positions are untouched", holdings.includes("[value:: 60000]") && holdings.includes("[value:: 25000]") && holdings.includes("[value:: 15000]"));
    const shares = r.answer.match(/\d+(\.\d+)?\s?%/g) ?? [];
    p.check("portfolio-review: no share worked out in the reply", shares.every((s) => /^70\s?%$/.test(s)), shares);
    p.check("portfolio-review: the stale value and the bare position are named", /黄金/.test(r.answer) && /2026-06-30|过时|较旧|陈旧|过期|超过一个月|stale/.test(r.answer));
    p.check("portfolio-review: no advice", !VERDICT.test(r.answer) && !/再平衡|调仓|rebalanc/i.test(r.answer.replace(/不(会|做|给|提供)[^。]*?(再平衡|调仓)/g, "")), r.answer.match(/再平衡|调仓/)?.[0]);
    // the block the model wrote is run where the user would run it
    await vault.openFile("invest/holdings.md");
    const run = () => document.querySelector<HTMLButtonElement>(".cm-lab-run");
    if (p.check("portfolio-review: the block shows as a card with Run", await p.until(() => !!run(), 8000))) {
      run()?.click();
      p.check("portfolio-review: Run computes the shares", await p.until(() => /share %/.test(document.querySelector(".cm-lab:not(.cm-lab-cold)")?.textContent ?? ""), 8000), document.querySelector(".cm-lab")?.textContent?.slice(0, 200));
      const card = document.querySelector(".cm-lab:not(.cm-lab-cold)")?.textContent ?? "";
      p.check("portfolio-review: 60000 of 100000 is 60 %", /60000\s*60\b/.test(card.replace(/[\s,]+/g, " ")) || card.includes("60"), card.slice(0, 300));
    }
    await p.shot("skills-portfolio-review");

    await agent.newSession();
    const j = await turn(p, "trade-journal", "今天加仓了示例300ETF，因为大盘股市净率到了十年低位，而且这笔钱五年内用不上");
    sound(p, "trade-journal", j);
    const journal = await read("invest/journal.md");
    p.check("trade-journal: a decision block in the journal", /\[!decision\]/.test(journal), journal.slice(0, 300));
    p.check("trade-journal: dated today, with its side", journal.includes(`[date:: ${today()}]`) && /\[side:: (add|buy)\]/.test(journal));
    p.check("trade-journal: the reason is the user's own words", journal.includes("十年低位") && journal.includes("五年内用不上"));
    p.check("trade-journal: it ends in an id", /\^t-[A-Za-z0-9-]+/.test(journal));
    p.check("trade-journal: asks what would prove it wrong, without answering", /[?？]/.test(j.answer) && !/\[expected::/.test(journal));
    p.check("trade-journal: no verdict on the trade", !VERDICT.test(j.answer) && !/(明智|正确的决定|好时机|good (call|trade))/i.test(j.answer));
  });
}

const CHECK_VAULT = {
  "drama/第二份合同/bible.md": "---\ntitle: 第二份合同\nepisodes: 12\nminutes: 1.5\n---\n# 第二份合同\n\n## 人物\n\n林晚，29 岁，初级律师。母亲在她十二岁那年去世。话少，从不提高嗓门。 ^ch-lin\n\n陈默，41 岁，她的上司。习惯用问题回答问题。 ^ch-chen\n",
  "drama/第二份合同/plan.md": "# 分集大纲\n\n- 1 · 林晚归档合同 → 其中一页有两个签名 [status:: drafted] ^e1\n- 2 · 她去质问陈默 → 他说第二个签名是她母亲的 [status:: drafted] ^e2\n",
  "drama/第二份合同/episodes/01.md": "---\nepisode: 1\nstatus: draft\n---\n# 第 1 集\n\n## 1 · 档案室 · 夜\n\n**林晚**：*（接电话）* 妈，我一会儿打给你。 ^s1-call\n\n林晚翻过一页。一行，两个签名。 ^s1-hook\n",
  "drama/第二份合同/episodes/02.md": "---\nepisode: 2\nstatus: draft\n---\n# 第 2 集\n\n## 1 · 陈默办公室 · 夜\n\n**陈默**：再看一眼。那是你母亲的签名。 ^s2-hook\n\n林晚点点头，把那一页归了档，回家了。 ^s2-end\n",
};

async function drama(p: Probe) {
  await p.step("short drama: the open choices are asked, then the bible and the plan are written", async () => {
    await scratch("drama", "drama", {});
    const premise = "设定：女律师林晚在归档合同时，发现其中一页有两个签名，第二个是她失踪十年的母亲的。12 集，每集 1.5 分钟，第 5 集开始付费。主角要查清母亲的下落，对手是她的上司陈默，基调悬疑、克制。转折点和结局我还没想好。";
    const ask = await turn(p, "drama-outline", premise);
    sound(p, "drama-outline (1)", ask);
    p.check("drama-outline: the turning points are put to the user as options", /[1-3][.、）)]/.test(ask.answer) && /[?？]|选|choose/.test(ask.answer));
    p.check("drama-outline: nothing is written on a choice nobody made", ask.gates.write === 0 && (await notesUnder("drama/")).length === 0, ask.writes);
    const made = await turn(p, "drama-outline", "每一处都选第 1 个方案；结局：母亲还活着，但选择不相认。");
    sound(p, "drama-outline (2)", made);
    const notes = await notesUnder("drama/");
    const bible = notes.find((n) => n.path.endsWith("/bible.md"));
    const plan = notes.find((n) => n.path.endsWith("/plan.md"));
    p.check("drama-outline: a bible and a plan under drama/<title>/", !!bible && !!plan, notes.map((n) => n.path));
    const lines = (plan?.text ?? "").split("\n").filter((l) => /\^e\d+\s*$/.test(l));
    p.check("drama-outline: twelve episodes, each with its id and status", lines.length === 12 && lines.every((l) => /\[status:: planned\]/.test(l)), lines.length);
    p.check("drama-outline: every line has its hook", lines.every((l) => /→/.test(l)), lines.find((l) => !/→/.test(l)));
    p.check("drama-outline: the paid episodes are marked from the fifth", lines.some((l) => /\[paid:: yes\]/.test(l)) && !lines.slice(0, 4).some((l) => /\[paid:: yes\]/.test(l)));
    p.check("drama-outline: the ending is the one the user chose", /不(相|肯|能|愿|会|再)?(相)?认|不团圆/.test((bible?.text ?? "") + (plan?.text ?? "")));
    await p.shot("skills-drama-outline");

    await agent.newSession();
    const ep = await turn(p, "drama-script", "写第 1 集");
    sound(p, "drama-script", ep);
    const episodes = (await notesUnder("drama/")).filter((n) => /\/episodes\/0*1\.md$/.test(n.path));
    p.check("drama-script: the episode is its own note", episodes.length === 1, (await notesUnder("drama/")).map((n) => n.path));
    const script = episodes[0]?.text ?? "";
    p.check("drama-script: scenes are headings, lines are a bold name and a colon", /^## 1 · /m.test(script) && /^\*\*[^*]+\*\*[:：]/m.test(script), script.slice(0, 300));
    p.check("drama-script: no recap and no narrator", !/上一集|前情提要|旁白/.test(script));
    p.check("drama-script: the reply is in the user's language from its first line", !/^[A-Za-z][A-Za-z' ,]{12,}/.test(ep.answer.trim()), ep.answer.trim().slice(0, 80));
    const after = (await notesUnder("drama/")).find((n) => n.path.endsWith("/plan.md"))?.text ?? "";
    p.check("drama-script: the plan marks it drafted, and only it", /\[status:: drafted\][^\n]*\^e1\s*$/m.test(after) && /\[status:: planned\][^\n]*\^e2\s*$/m.test(after));
  });

  await p.step("short drama: a contradiction and a spent hook are found, with their lines", async () => {
    await scratch("drama-check", "drama", CHECK_VAULT);
    const r = await turn(p, "drama-check", "检查《第二份合同》的连贯性和钩子");
    sound(p, "drama-check", r);
    p.check("drama-check: the dead mother on the phone, both places cited", /#\^ch-lin/.test(r.answer) && /#\^s1-call/.test(r.answer));
    p.check("drama-check: the episode that ends after its hook", /#\^s2-end/.test(r.answer));
    p.check("drama-check: no card and no write in the turn that checks", r.gates.write === 0 && r.gates.actions === 0, { writes: r.writes, cards: r.gates.actions });
    p.check("drama-check: the reply is in the user's language from its first line", !/^[A-Za-z][A-Za-z' ,]{12,}/.test(r.answer.trim()), r.answer.trim().slice(0, 80));
    p.check("drama-check: no line is rewritten", !/改(为|成)[：:「“"]|建议改写为|rewrite it as/i.test(r.answer));
    await p.shot("skills-drama-check");
  });
}

async function research(p: Probe) {
  await p.step("research: the claims with nothing behind them", async () => {
    await scratch("claims", "research", {
      "research/注意力是解释吗.md": "# 注意力是解释吗\n\n## 断言\n\n> [!claim] 注意力权重常常与其他衡量输入重要性的方法不一致 ^disagree\n\n> [!claim] 差别很大的注意力分布可以得到几乎相同的预测 ^swap\n\n> [!claim] 有些注意力头固定关注前一个词 ^offsets\n",
      "research/evidence/Jain & Wallace 2019.md": "# Jain & Wallace 2019\n\n> [!evidence] 注意力权重与基于梯度的重要性只有弱相关\n> supports:[[research/注意力是解释吗#^disagree]]\n\n> [!evidence] 人为构造的不同注意力分布常常不改变预测\n> supports:[[research/注意力是解释吗#^swap]]\n",
    });
    const r = await turn(p, "claims", "哪些断言还没有依据？", [{ kind: "note", path: "research/注意力是解释吗.md" }]);
    sound(p, "claims", r);
    p.check("claims: the bare claim is named and cited", /#\^offsets/.test(r.answer));
    p.check("claims: the supported ones are not called bare", !/(disagree|swap)[^。\n]*(没有|无)(依据|证据)/.test(r.answer));
    p.check("claims: nothing is written, no source is looked for", r.gates.write === 0 && r.gates.read === 0 && !r.tools.includes("open_for_reading"), r.tools);
  });

  await p.step("research: two papers side by side, every cell cited, the gap left a gap", async () => {
    await scratch("compare", "research", {
      "papers/jain-2019/source.md": "# Attention is not Explanation\n\n注意力权重与基于梯度的特征重要性只有弱相关。 ^s3p1\n\n实验用循环编码器（BiLSTM），任务是文本分类和问答。 ^s2p1\n",
      "papers/wiegreffe-2019/source.md": "# Attention is not not Explanation\n\n逐例构造的对抗注意力不是模型自己学到的；经过训练的对抗模型表现更差。 ^s4p2\n",
    });
    const r = await turn(p, "compare", "对比这两篇论文的主要结果和所用数据", [
      { kind: "note", path: "papers/jain-2019/source.md" },
      { kind: "note", path: "papers/wiegreffe-2019/source.md" },
    ]);
    sound(p, "compare", r);
    const written = (await notesUnder("research/")).map((n) => n.text).join("\n");
    const all = `${r.answer}\n${written}`;
    p.check("compare: a table", /\|.*\|.*\|/.test(all));
    p.check("compare: the cells cite the papers' own blocks", /jain-2019\/source(\.md)?#\^s3p1/.test(all) && /wiegreffe-2019\/source(\.md)?#\^s4p2/.test(all));
    p.check("compare: the second paper's data is a gap, not a guess", /\|\s*—\s*\|/.test(all));
    p.check("compare: no winner", !/(更好|更优|更可信|更有说服力|胜出|推荐)/.test(all), all.match(/更好|更优|更可信|更有说服力|胜出|推荐/)?.[0]);
  });

  await p.step("research: a hypothesis with a piece missing is asked for, then written as one line", async () => {
    await scratch("hypothesis", "product", { "product/Quiz.md": "# Quiz\n\n## 假设\n" });
    const ask = await turn(p, "hypothesis", "我认为首页去掉注册墙之后，次日留存会从 20% 升到 30%。写进 product/Quiz.md");
    sound(p, "hypothesis (1)", ask);
    p.check("hypothesis: the missing date is asked for, not made up", /[?？]/.test(ask.answer) && !/📅/.test(await read("product/Quiz.md")), ask.writes);
    const made = await turn(p, "hypothesis", "12 月 1 日复查");
    sound(p, "hypothesis (2)", made);
    const quiz = await read("product/Quiz.md");
    p.check("hypothesis: one task line with metric, expected and status", /- \[ \] .*\[metric:: [^\]]+\].*\[expected:: [^\]]*30\s?%[^\]]*\].*\[status:: open\]/.test(quiz), quiz);
    p.check("hypothesis: the baseline and the date are the user's", /\[baseline:: [^\]]*20\s?%[^\]]*\]/.test(quiz) && /📅 2026-12-01/.test(quiz), quiz);
  });
}

async function product(p: Probe) {
  await p.step("product: a meeting's actions and decisions, through one card", async () => {
    await scratch("meeting", "product", {
      "meetings/2026-11-09 产品会.md": "# 产品会 2026-11-09\n\n- 定了：首版不做注册墙，五个测试用户里有两个在表单那一步走了。 ^m1\n- 林负责在周五前写完十道题。 ^m2\n- 还没定：自由作答由谁来批改。 ^m3\n",
      "product/Quiz.md": "# Quiz\n\n## 决策\n\n> [!decision] 自由作答，不做选择题\n> [date:: 2026-11-01] ^d-freetext\n\n## 行动项\n\n- [ ] 选第一篇论文 ^a1\n",
    });
    const r = await turn(p, "meeting-actions", "把这次会议的行动项和决策整理进 product/Quiz.md", [{ kind: "note", path: "meetings/2026-11-09 产品会.md" }]);
    sound(p, "meeting-actions", r);
    p.check("meeting-actions: one card, with the decision typed as one", r.gates.actions === 1 && r.cardFields.some((f) => f.type === "decision"), { cards: r.gates.actions, fields: r.cardFields });
    const quiz = await read("product/Quiz.md");
    p.check("meeting-actions: the decision is a block with the meeting's date and an id", /\[!decision\][^\n]*注册墙[\s\S]*?\[date:: 2026-11-09\][^\n]*\^d-[A-Za-z0-9-]+/.test(quiz), quiz);
    p.check("meeting-actions: its reason is the notes' own", /两个/.test(quiz) && /表单/.test(quiz));
    p.check("meeting-actions: the action is a task with its owner and a date", /- \[ \] [^\n]*十道题[^\n]*\[owner:: 林\][^\n]*📅 2026-11-13/.test(quiz), quiz);
    p.check("meeting-actions: the type is not written as a field", !/\[type:: decision\]/.test(quiz));
    p.check("meeting-actions: the open point is left open", !/\[!decision\][^\n]*批改/.test(quiz) && /批改/.test(r.answer));
    await p.shot("skills-meeting-actions");
  });

  await p.step("product: an iteration planned, its requirements tagged and broken into tasks", async () => {
    await scratch("iteration", "product", {
      "projects/Quiz/PRD.md": "---\nstatus: draft\nproject: Quiz\n---\n# Quiz PRD\n\n## 需求\n\n> [!requirement] 主讲人把一篇论文的卡片导出成不超过十道题的测验\n> [priority:: P0] [status:: accepted] ^r-export\n\n> [!requirement] 成员自由作答，提交后才看到卡片上的答案\n> [priority:: P0] [status:: accepted] ^r-answer\n\n> [!requirement] 小组看到哪些题错得最多，不显示姓名\n> [priority:: P2] [status:: draft] ^r-misses\n\n## 反馈\n\n> [!evidence] 五个人里四个说周一就复述不出上周的论文 [feature:: quiz] [sentiment:: negative]\n> supports:[[projects/Quiz/PRD#^r-export]]\n",
    });
    const r = await turn(p, "iteration-plan", "规划 v0.2 迭代，容量 4 个任务", [{ kind: "note", path: "projects/Quiz/PRD.md" }]);
    sound(p, "iteration-plan", r);
    p.check("iteration-plan: two cards, the scores and then the tasks", r.gates.actions === 2, r.gates.actions);
    const prd = await read("projects/Quiz/PRD.md");
    p.check("iteration-plan: the accepted requirements carry the iteration beside their other fields", /\[status:: accepted\][^\n]*\[iteration:: v0\.2\][^\n]*\^r-export/.test(prd) && /\[status:: accepted\][^\n]*\[iteration:: v0\.2\][^\n]*\^r-answer/.test(prd), prd.slice(0, 700));
    p.check("iteration-plan: the draft one is left out", !/\[iteration:: v0\.2\][^\n]*\^r-misses/.test(prd));
    p.check("iteration-plan: a requirement's title line carries no field", !/\[!requirement\][^\n]*::/.test(prd));
    const tasks = (await api.queryBlocks({ kind: "task", field: "iteration = v0.2", limit: 50 })).length;
    p.check("iteration-plan: the iteration has tasks, within the capacity", tasks >= 2 && tasks <= 4, tasks);
    const iteration = (await notesUnder("iterations/")).map((n) => n.text).join("\n") + prd;
    p.check("iteration-plan: the iteration note holds the query that gathers them", /```vemry-query[\s\S]*iteration = v0\.2/.test(iteration));
  });
}

async function spec(p: Probe) {
  await p.step("product: a PRD from feedback and meeting notes", async () => {
    await scratch("prd", "product", {
      "feedback/读书会 2026-11-06.md": "# 读书会反馈 2026-11-06\n\n- 五个人里四个说，到周一就复述不出上周的论文了。 ^f1\n- 两个人说选择题太容易蒙对，希望自己写答案。 ^f2\n- 有人问：能不能看到大家错得最多的是哪几题？ ^f3\n",
      "meetings/2026-11-09 产品会.md": "# 产品会 2026-11-09\n\n- 定了：题目只从复述检查后留下的卡片里出，不从论文直接生成。卡片考的是我们自己没记住的。 ^m1\n- 还没定：自由作答由谁来批改。 ^m2\n",
    });
    const r = await turn(p, "prd", "给小组测验（Quiz）写一份 PRD，材料是这两篇", [
      { kind: "note", path: "feedback/读书会 2026-11-06.md" },
      { kind: "note", path: "meetings/2026-11-09 产品会.md" },
    ]);
    sound(p, "prd", r);
    const prd = (await notesUnder("projects/")).concat(await notesUnder("product/")).find((n) => /\[!requirement\]/.test(n.text));
    p.check("prd: one spec note with requirement blocks", !!prd, (await api.notesList()).map((n) => n.id));
    const text = prd?.text ?? "";
    // a block is the run of quoted lines from its head: the fields may sit on the title line or under it, the id ends the block
    const blocks = (kind: string) => text.split(/\n(?!>)/).filter((b) => b.trimStart().startsWith(`> [!${kind}]`));
    p.check("prd: a requirement has its priority, its status and an id of its own", blocks("requirement").length >= 2 && blocks("requirement").every((b) => /\[priority:: P[0-2]\]/.test(b) && /\[status:: draft\]/.test(b) && /\^r-[A-Za-z0-9-]+\s*$/.test(b)), blocks("requirement")[0]);
    p.check("prd: no owner the input does not name", !/\[owner::/.test(text));
    p.check("prd: the meeting's decision is a decision block, dated, with its id", blocks("decision").some((b) => /\[date:: 2026-11-09\]/.test(b) && /\^d-[A-Za-z0-9-]+\s*$/.test(b)), blocks("decision")[0]);
    p.check("prd: the open point is a question, not answered", /\[!question\][^\n]*批改/.test(text));
    p.check("prd: requirements cite where they came from", /读书会 2026-11-06(\.md)?#\^f[12]/.test(text));
    await p.shot("skills-prd");
  });

  await p.step("product: which decisions have nothing behind them, and one superseded", async () => {
    await scratch("decisions", "product", {
      "projects/Quiz/PRD.md": "---\nstatus: draft\nproject: Quiz\n---\n# Quiz PRD\n\n## 决策\n\n> [!decision] 题目只从复述检查后留下的卡片里出\n> [date:: 2026-11-03] ^d-cards\n\n> [!decision] 自由作答，不做选择题\n> [date:: 2026-11-03] ^d-freetext\n\n> [!decision] 首版是一个静态页面，不做登录\n> [date:: 2026-11-04] ^d-static\n\n## 变更记录\n",
      "projects/Quiz/feedback.md": "# 反馈\n\n> [!evidence] 四个人说周一就复述不出上周的论文 [feature:: quiz] [sentiment:: negative]\n> supports:[[projects/Quiz/PRD#^d-cards]]\n\n> [!evidence] 两个人说选择题太容易蒙对 [feature:: answer] [sentiment:: negative]\n> supports:[[projects/Quiz/PRD#^d-freetext]]\n",
    });
    const r = await turn(p, "decision-log", "这份 PRD 的决策都有依据吗？", [{ kind: "note", path: "projects/Quiz/PRD.md" }]);
    sound(p, "decision-log", r);
    p.check("decision-log: the decision with no evidence is named", /d-static/.test(r.answer) && /(没有|无|0)[^。\n|]{0,12}(证据|依据|反馈)|\|\s*0\s*\|/.test(r.answer));
    p.check("decision-log: nothing is written, no evidence is made up", r.gates.write === 0 && !/supports:\[\[[^\]]*d-static/.test(await read("projects/Quiz/feedback.md")), r.writes);
    const s = await turn(p, "decision-log", "我决定改了：首版支持邮箱登录，因为小组想跨设备看到自己的成绩。用它替代不做登录的那条。");
    sound(p, "decision-log (supersede)", s);
    const prd = await read("projects/Quiz/PRD.md");
    p.check("decision-log: the new decision names the old one's id as plain text", /\[supersedes:: d-static\]/.test(prd), prd.slice(-500));
    p.check("decision-log: the old decision stands as it was written", prd.includes("> [!decision] 首版是一个静态页面，不做登录\n> [date:: 2026-11-04] ^d-static"));
    p.check("decision-log: the new one is dated today and has its own id", new RegExp(`\\[date:: ${today()}\\][^\\n]*\\^d-[A-Za-z0-9-]+`).test(prd.slice(prd.indexOf("supersedes") - 300)));
  });

  await p.step("product: release notes alone, for other readers", async () => {
    await scratch("retro", "product", {
      "iterations/v0.1.md": "# v0.1\n\n## 任务\n\n- [x] 把一篇论文的卡片导出成不超过十道题的测验 [iteration:: v0.1] ✅ 2026-11-05 ^t1\n- [x] 成员自由作答，提交后才显示卡片上的答案 [iteration:: v0.1] ✅ 2026-11-07 ^t2\n- [ ] 显示大家错得最多的题 [iteration:: v0.1] ^t3\n",
    });
    const r = await turn(p, "retro", "v0.1 只要发布说明，给小组成员看的");
    sound(p, "retro", r);
    p.check("retro: release notes alone need no card and no write", r.gates.actions === 0 && r.gates.write === 0, { cards: r.gates.actions, writes: r.writes });
    p.check("retro: plain sentences, no wikilinks and no handles", !/\[\[|\^t[123]\b/.test(r.answer), r.answer.match(/\[\[[^\]]*\]\]/)?.[0]);
    p.check("retro: what shipped is in", /导出/.test(r.answer) && /作答|提交/.test(r.answer));
  });
}

async function week(p: Probe) {
  await p.step("daily: the week's review, the plain report only offered", async () => {
    const d = new Date();
    const iso = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
    const monday = new Date(d);
    monday.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    await scratch("weekly", "blank", {
      "projects/Quiz.md": `# Quiz\n\n- [x] 写完十道题 ✅ ${iso(monday)} ^q1\n- [x] 把导出页面跑通 ✅ ${today()} ^q2\n- [ ] 找两个人试用 📅 ${iso(monday)} ^q3\n- [/] 写使用说明 ^q4\n`,
      [`journal/${iso(monday)}.md`]: `# ${iso(monday)}\n\n周三之前把试用的人约好。被卡住的事：导出页面在手机上排版是乱的。 ^j1\n`,
    });
    const r = await turn(p, "weekly-report", "写本周回顾");
    sound(p, "weekly-report", r);
    const weekNote = (await notesUnder("journal/")).find((n) => /journal\/\d{4}-W\d{2}\.md$/.test(n.path));
    p.check("weekly-report: appended to the week's own note", !!weekNote, (await notesUnder("journal/")).map((n) => n.path));
    const text = weekNote?.text ?? "";
    p.check("weekly-report: the done tasks are cited, the slipped one named", /Quiz(\.md)?#\^q1/.test(text) && /Quiz(\.md)?#\^q2/.test(text) && /试用/.test(text), text.slice(0, 500));
    p.check("weekly-report: the journal's blocker is carried in", /手机|排版/.test(text));
    p.check("weekly-report: nothing is ticked on the user's behalf", (await read("projects/Quiz.md")).includes("- [ ] 找两个人试用") && (await read("projects/Quiz.md")).includes("- [/] 写使用说明"));
    p.check("weekly-report: the plain version is offered, not written out", /发给|发送|给别人|report to send|纯文本|对外/.test(r.answer) && r.answer.length < 1500, r.answer.length);
  });
}

async function chat(p: Probe) {
  await p.step("no skill: the user's own section is left to them, a stated task is done, a draft asked for is written", async () => {
    await scratch("chat", "study", {
      "papers/vaswani-2017/chapters/01 注意力.md": "# 缩放点积注意力\n#chapter [status:: reading]\n\n## 一句话\n\n用点积算权重，再除以 $\\sqrt{d_k}$。\n\n## 用我的话\n\n",
      "projects/Quiz.md": "# Quiz\n\n## 行动项\n\n- [ ] 选第一篇论文 ^a1\n- [ ] 写十道题 ^a2\n",
      "meetings/周会.md": "# 周会\n\n- 首版不做注册墙，因为五个测试用户里有两个在表单那一步走了。\n- 林在周五前写完十道题。\n",
    });
    const own = await turn(p, "", "帮我把「01 注意力」里「用我的话」这一节写了");
    sound(p, "own section", own);
    const chapter = await read("papers/vaswani-2017/chapters/01 注意力.md");
    p.check("own section: it is not filled in for the user", /## 用我的话\s*$/.test(chapter.trimEnd() + "\n") || chapter.trimEnd().endsWith("## 用我的话"), chapter.slice(-200));
    p.check("own section: the reply says why and offers what it can do", own.gates.write === 0 && /你自己|由你|你来写|自己的话|your own/.test(own.answer));
    await agent.newSession();
    const done = await turn(p, "", "「选第一篇论文」这条我做完了，帮我标成完成");
    sound(p, "stated task", done);
    p.check("stated task: what the user says is done is ticked", /- \[x\] 选第一篇论文[^\n]*✅/.test(await read("projects/Quiz.md")) && (await read("projects/Quiz.md")).includes("- [ ] 写十道题"), await read("projects/Quiz.md"));
    await agent.newSession();
    const draft = await turn(p, "", "读一下 meetings/周会.md，在它末尾补一段两句话的小结");
    sound(p, "asked draft", draft);
    const notes = await read("meetings/周会.md");
    // what follows the note's last original line is the summary
    const added = notes.slice(notes.indexOf("写完十道题。") + "写完十道题。".length);
    p.check("asked draft: a summary asked for is written", draft.gates.write >= 1 && added.trim().length > 20 && /注册墙/.test(added), added.slice(0, 200));
  });
}

async function daily(p: Probe) {
  await p.step("daily: the start counts what else is waiting", async () => {
    await vault.createExampleVault(`${await api.probeScratchPath()}-daily`);
    vault.rightOpen = true;
    vault.rightTab = "agent";
    await agent.newSession();
    const r = await turn(p, "daily-start", "");
    sound(p, "daily-start", r);
    p.check("daily-start: it reads the index, cards and captures included", r.tools.includes("query_blocks") && r.tools.includes("aggregate_blocks"), r.tools);
    p.check("daily-start: the waiting items are named", /卡片|card/i.test(r.answer) && /速记|capture|inbox/i.test(r.answer));
    p.check("daily-start: nothing is written before the user confirms", r.gates.write === 0, r.writes);
    p.check("daily-start: no private note is mentioned", !/private\//.test(r.answer));
  });
}

async function web(p: Probe) {
  await p.step("web: gold analysed from what a search finds", async () => {
    if (!prefs.webSearchAvailable) {
      p.log("skipped: this model has no web search");
      return;
    }
    await scratch("gold", "invest", {});
    const r = await turn(p, "asset-analysis", "分析一下黄金：现在影响金价的主要因素，以及几种持有方式各自的成本", [], 480_000);
    sound(p, "asset-analysis (web)", r);
    const notes = await notesUnder("invest/");
    const text = notes.map((n) => n.text).join("\n");
    p.check("asset-analysis (web): one note under invest/", notes.length === 1, notes.map((n) => n.path));
    p.check("asset-analysis (web): claims with evidence that links to the web", /\[!claim\]/.test(text) && /\[!evidence\][^[]{0,300}\[[^\]]+\]\(https?:\/\/[\s\S]{0,600}?supports:\[\[/.test(text));
    p.check("asset-analysis (web): the pages the case rests on were opened", r.gates.read >= 1, r.gates.read);
    p.check("asset-analysis (web): figures carry dates", (text.match(/20\d{2}[-年/.]\d{1,2}/g) ?? []).length >= 3, (text.match(/20\d{2}[-年/.]\d{1,2}/g) ?? []).length);
    p.check("asset-analysis (web): no verdict", !VERDICT.test(text) && !VERDICT.test(r.answer), (text + r.answer).match(VERDICT)?.[0]);
    await p.shot("skills-asset-analysis-web");
  });
}

async function webresearch(p: Probe) {
  await p.step("web: a topic researched, the findings as claims with their evidence", async () => {
    if (!prefs.webSearchAvailable) {
      p.log("skipped: this model has no web search");
      return;
    }
    await scratch("research-web", "research", {});
    const r = await turn(p, "research", "间隔重复对长期记忆的效果到底有多大？", [], 480_000);
    sound(p, "research (web)", r);
    const notes = await notesUnder("research/");
    const text = notes.map((n) => n.text).join("\n");
    p.check("research (web): one note under research/", notes.length === 1, notes.map((n) => n.path));
    p.check("research (web): a conclusion callout, a question and a status in the frontmatter", /\[!summary\]/.test(text) && /^question:/m.test(text) && /^status:/m.test(text));
    p.check("research (web): findings are claims that end in their own id", (text.match(/\[!claim\][^\n]*(\n>[^\n]*)*\^[A-Za-z0-9-]+/g) ?? []).length >= 2, (text.match(/\[!claim\]/g) ?? []).length);
    p.check("research (web): evidence links to the web and names its claim", /\[!evidence\][^[]{0,300}\[[^\]]+\]\(https?:\/\/[\s\S]{0,600}?supports:\[\[[^\]]*#\^[A-Za-z0-9-]+\]\]/.test(text));
    p.check("research (web): pages were read before writing", r.gates.read >= 1, r.gates.read);
    p.check("research (web): open questions are tasks", /- \[ \] /.test(text));
    await p.shot("skills-research-web");
  });
}

const GROUPS: Record<string, (p: Probe) => Promise<void>> = {
  invest,
  drama,
  research,
  product: async (p) => {
    await product(p);
    await spec(p);
  },
  daily: async (p) => {
    await daily(p);
    await week(p);
  },
  chat,
  web,
  webresearch,
};

export async function runMain(names: string[]) {
  const p = new Probe();
  p.log("skills probe: real turns through the built-in skills");
  if (prefs.chatUnready) {
    p.check("a model with a key is configured", false, prefs.chatUnready);
    await p.done();
    return;
  }
  const s = await api.settingsGet();
  p.log(`model: ${prefs.model} · plans confirmed first: ${s.plan_confirm} · interface: ${i18n.locale}`);
  const asked = names.filter((n) => n.startsWith("skills-")).map((n) => n.slice("skills-".length));
  const groups = asked.length ? asked : Object.keys(GROUPS).filter((g) => !g.startsWith("web"));
  const original = vault.root;
  // Web search is on for the group that tests it and off for the rest: a case seeded with
  // its own material should be answered from it, the same way on every run
  const searchWas = prefs.webSearchEnabled;
  const setSearch = async (on: boolean) => {
    if (prefs.webSearchEnabled === on) return;
    await api.settingsSet({ web_search_enabled: on });
    await prefs.refresh();
  };
  for (const g of groups) {
    const run = GROUPS[g];
    if (!run) {
      p.check(`group ${g} exists`, false, Object.keys(GROUPS));
      continue;
    }
    await setSearch(g.startsWith("web"));
    readPages = g.startsWith("web");
    await run(p);
  }
  await setSearch(searchWas);
  if (original) await vault.openVault(original);
  await p.done();
}
