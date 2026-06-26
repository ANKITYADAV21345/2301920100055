# Notification App - Priority Inbox

This service implements the Stage 6 Priority Inbox algorithm. It fetches student notifications and ranks the top 10 based on priority and recency.

## Priority Ranking Logic
Priority is calculated using a compound weight and age score:
```
PriorityScore = (Weight * 24 hours in seconds) + UnixTimestamp
```
Where notification types are mapped to weights:
- `Placement`: 3 (Highest)
- `Result`: 2
- `Event`: 1 (Lowest)

This formula boosts Placement and Result notifications by 48 and 24 hours respectively, allowing important announcements to stay at the top of the inbox while still letting fresh, time-sensitive events bubble up dynamically as older ones age.

## Setup & Running
Install dependencies:
```bash
npm install
```

Run the Priority Inbox script to view the top 10 notifications:
```bash
node priority_inbox.js
```
The raw JSON results will be written to `priority_inbox_output.json`.
