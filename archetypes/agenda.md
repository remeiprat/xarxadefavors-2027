---
title: "{{ replace .File.ContentBaseName "-" " " | title }}"
date: {{ .Date }}
eventDate: {{ now.Format "2006-01-02" }}
eventTime: ""
location: ""
category: ""
summary: ""
reviewNotes: []
---
