# v71 Backend-only audit
Backend (Supabase, sync+pull+realtime): profiles, workspaces, members, invites, tasks, deliverables, chat+reads, appeals+messages, notifications, transactions, ratings, platform/fee settings, support tickets, address book, user preferences (dismissed writeups, network, balance hide, onboarding).
Local only justified: wallet session (public address), selected space, XLM price cache, device id, backend config, workspace/tx/profile cache for instant render (backend authoritative, auto-sync on every save + pull on connect).
No local-only creation: save() schedules backend sync; recordTx/address/ticket/preference writes post backend with honest failure toast + retry on reconnect.
