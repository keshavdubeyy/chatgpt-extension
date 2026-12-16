# Mell Privacy Policy

**Last updated: December 2026**

The full policy, including the download page, is at https://getmell.vercel.app/privacy.

Mell ("Mell – Chat Manager for ChatGPT") is a browser extension that adds conversation-management features to ChatGPT (chatgpt.com). It runs only on chatgpt.com.

## Information Mell accesses

Mell may access:

- ChatGPT conversation titles and conversation identifiers shown or available within ChatGPT (for example in the sidebar and in ChatGPT's Search).
- Conversation date metadata (when a conversation was created and last updated), used only for the Last activity, Group by date and Sort by features.
- The user's existing signed-in ChatGPT session, used only to request that date metadata from ChatGPT. The session's access token is used for those requests and is never stored by Mell.
- The addresses and status codes of requests ChatGPT itself makes, read from the browser, so Mell can notice when ChatGPT is limiting requests and pause. Mell does not read the contents of those requests.

Mell does not read the contents of your conversations.

## How this information is used

Mell uses this information only to provide its user-facing features:

- selecting multiple conversations,
- filtering, grouping and sorting conversations,
- archiving conversations,
- deleting conversations,
- checking that an archive or delete really took effect, and
- reducing repeated requests to ChatGPT through local caching and by pausing when ChatGPT is limiting requests.

Archive and delete are performed by Mell clicking ChatGPT's own Archive and Delete options, only after you select conversations and confirm.

## Local storage

Mell stores data only on your device:

- **Cached conversation date metadata** (conversation identifiers with their created / last-updated times), stored with Chrome's extension storage (`chrome.storage.local`).
- **Usage counts waiting to be sent** (see "Usage counts" below), and a random install id.
- **Short-lived session data**, stored in the ChatGPT tab's session storage and removed when the tab is closed: the identifiers and titles of conversations Mell just archived or deleted (used to check, after you reload the page, that they stayed archived or deleted), and the time until which Mell pauses because ChatGPT was limiting requests.

Your selections and filter, group and sort settings are kept in memory only and are not saved.

## Usage counts

Mell sends simple usage counts to its own server (https://getmell.vercel.app), linked to the email you used to download Mell:

- that you opened ChatGPT with Mell that day,
- that you pressed Select or Select all,
- that you archived or deleted, with how many chats were selected, done and failed,
- that you pressed Stop, Retry or Continue,
- that you changed a filter, group or sort setting,
- that ChatGPT was limiting requests,
- plus a random install id, the Mell version, the browser family and the operating system.

Mell never sends conversation titles, conversation identifiers, conversation content, cached metadata or authentication information. IP addresses are not stored.

You can turn usage counts off any time: in ChatGPT, open the … menu next to Recents and switch **Share usage stats** off. Mell then sends one last message saying it was turned off, and nothing after that.

## Data sharing

Mell does not sell user data. Usage counts and your email are processed by Vercel (hosting), Supabase (database) and Google (Gmail, for the download email) on Mell's behalf, and are not shared with advertisers, data brokers or anyone else.

To delete your data or get a copy, email the contact address below from the address you signed up with.

## Authentication

Mell relies on your existing ChatGPT session to provide certain features. Mell does not use authentication information for any purpose unrelated to the extension's functionality, and does not store it.

## Data retention

Cached date metadata stays stored on your device until it is replaced, the extension is removed, or the browser clears the extension's stored data. Session data is removed when the ChatGPT tab is closed.

## Security

Mell requests only the browser permissions needed for its stated features: `storage`, `alarms` (to send usage counts in small batches) and access to chatgpt.com. Apart from requests to chatgpt.com on your behalf, its only network requests are the usage counts described above, sent over HTTPS.

## Changes

If this policy changes, the updated version will be published at this address with a new "Last updated" date.

## Contact

For privacy questions or support, contact: **keshavdubey.design@gmail.com**
