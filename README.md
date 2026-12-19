# b.meet - The Future of Seamless Communication

## Imagine a world where virtual meetings feel as natural as real-life conversations.
With **b.meet**, that world is here. No more clunky connections, no frustrating delays—just **smooth, crystal-clear communication** designed to keep you focused on what truly matters: **connecting with people.**

![Screenshot 2025-03-06 182241](https://github.com/user-attachments/assets/8f36f9bd-659b-4d47-9d28-b049c78782f3)
![Screenshot 2025-03-06 182310](https://github.com/user-attachments/assets/fb31c68f-fbca-4967-aff5-184ea15dad47)
![Screenshot 2025-03-06 182453](https://github.com/user-attachments/assets/b844da6a-7c59-4057-a87c-d938425179b2)
![Screenshot 2025-03-06 182502](https://github.com/user-attachments/assets/d99671a2-4e14-4dd1-9a33-3f5e38bf67d7)

---

## 📱 Install b.meet as a PWA
Want a seamless experience? Install **b.meet** as a **Progressive Web App (PWA)**:
1. Open **b.meet** in your browser.
2. Click the **Install** button in your address bar (or go to **More options > Install**).
3. Enjoy **b.meet** as a standalone app!

---

## ⚡ Zero-Latency Performance
**No Waiting, No Interruptions**  
Say goodbye to awkward silences and missed cues. With **true zero-latency communication**, conversations happen **in real-time**. Whether you’re hosting a business meeting or catching up with friends, every word lands exactly when it’s spoken.

---

## 🌍 Open-Source Freedom
**Innovation for Everyone**  
Unlike other meeting platforms trapped behind closed doors, **b.meet is open-source**—driven by a **global community of developers**. Transparency, flexibility, and rapid improvements make it adaptable to your needs.

---

## 🔥 Built for Connection, Packed with Features
- **Stunning Video and Audio** – Every detail comes to life with high-definition clarity.
- **Effortless Screen Sharing** – Present ideas clearly and collaborate seamlessly.
- **Real-Time Chat** – Stay connected through dynamic conversations alongside your meetings.
- **Simple, Intuitive Design** – No tutorials required.
- **Join from Any Device** – Desktop, tablet, or phone—you’re always just a click away.

---

## 🔒 Security You Can Trust
Your **privacy is non-negotiable**. We protect your data with **enterprise-grade security protocols**, ensuring your conversations stay **private and secure**.

### Stream call membership

New meetings use the `strict` Stream call type. The app no longer accepts `default` call type links, so existing meetings created with `default` will not be joinable from b.meet. To apply member-only join and host moderation permissions, run a dry run and then explicitly apply the changes using credentials from `.env.local`:

```powershell
node --env-file=.env.local scripts/configure-stream-call-type.mjs strict
node --env-file=.env.local scripts/configure-stream-call-type.mjs strict --apply
```

The script removes `join-call` from `user` (and `guest` if present), grants it to `call_member`, `host`, and `admin`, and grants `mute-users`, `kick-user`, and `remove-call-member` to `host` and `admin`. Existing `user` grants are copied to `call_member` to preserve participant features; other role grants and call settings are preserved. Approved attendees are added as call members before joining.

Incoming meeting chat messages show a clickable in-app toast when the meeting page is visible; browser notifications can be enabled in Settings for messages received while it is hidden. Meeting reminders appear while b.meet is open when an upcoming meeting is less than 10 minutes away. Notifications when the app is closed require a separate push-notification service and are not enabled.

---

## 🚀 Why b.meet Stands Out
Unlike corporate platforms that don’t listen to their users, **b.meet** delivers what others can’t—
👉 **Unmatched Performance**  
👉 **Open Development**  
👉 **Real Innovation Without Compromise**

---

## 🌟 Experience b.meet for Free
We're offering **b.meet** completely free—no hidden fees, no gimmicks. Just a **powerful, open, and accessible** communication tool built for everyone.

### 🔗 Ready to Start?
**Try b.meet Now**  
No downloads, no installations—just **click, invite, and meet**.

---

**b.meet**—where innovation meets human connection.

