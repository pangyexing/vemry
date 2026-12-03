---
name: source
description: A reference source note (paper, article, PDF or clip) — its status tracks reading progress across note tables
kind: paragraph
tag: source
icon: ◈
fields:
  - key: status
    type: state
    values: [unread, reading, cited, done]
    default: unread
  - key: topics
    type: text
  - key: methods
    type: text
  - key: takeaway
    type: text
---
#source [status:: {{status}}]
