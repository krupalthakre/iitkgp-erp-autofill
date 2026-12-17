# IIT KGP ERP Autofill

A Chrome / Edge / Brave extension (Manifest V3) that fills the whole
[IIT Kharagpur ERP](https://erp.iitkgp.ac.in/) login form for you:

- **User ID** and **Password**
- **Security question answer**: whichever of your 3 questions ERP shows
- **Email OTP**: clicks *Get OTP*, reads the code from your Gmail and fills it in

## Install

1. Download this repo (green **Code** button → *Download ZIP*, then unzip it) or `git clone` it.
2. Open `chrome://extensions`, turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose the folder that contains `manifest.json`.
4. The settings page opens. Enter your User ID, password and security questions, then press **Save**.

## Use

Open <https://erp.iitkgp.ac.in/>. The extension then:

1. fills User ID + password, waits for ERP to show the security question,
2. fills the matching answer and presses **Get OTP**,
3. checks your Gmail every 3 s (for up to 2 min) and fills the OTP,
4. presses **Log In** if you turned that on in settings (it is off by default).

You can also run it from the toolbar button → **Fill login + OTP**.

**Security questions:** you don't have to type them in settings. When ERP shows a question
the extension doesn't know yet, type the answer yourself and press *Get OTP*. The extension
saves it, so the next time that question comes up it is filled automatically.

## How the OTP is read

The extension uses your **Gmail login in the same browser**. There is no Google API key, no OAuth app and no server.

1. **Gmail Atom feed** (`mail.google.com/mail/u/N/feed/atom`): lists unread inbox mail.
   It looks for the newest mail whose sender contains `iitkgp` (configurable) and that mentions an OTP,
   and takes the 6-digit code. Mails older than the OTP request, and the last OTP used, are ignored.
2. **Fallback:** if the feed fails, it reads the unread rows of an open Gmail tab.

So you need to be signed in, in that browser, to the Gmail account that receives the ERP OTP.
If it isn't your first Google account, set the account number (the `N` in `/mail/u/N/`) in settings.
If the OTP mail skips your inbox or is already read, it won't be found; type it in by hand then.

## Privacy & security: read this

- Your User ID, password and answers are stored **only in this browser profile**
  (`chrome.storage.local`, not synced, never sent anywhere except the ERP page itself).
- They are **not encrypted**. Anyone who can use your computer's Chrome profile can read them.
  Use this only on your own machine.
- Automating the OTP means one device holds everything needed to log in, so the second factor
  no longer protects you on that device. Decide if that trade-off is OK for you.
- To delete everything: Settings → **Delete all saved data**, or remove the extension.
- No credentials are in this repository. **Never commit your details** to a fork.

## Permissions

| Permission | Why |
|---|---|
| `https://erp.iitkgp.ac.in/*` | fill the login form |
| `https://mail.google.com/*` | read the OTP mail (Atom feed / open Gmail tab) |
| `storage` | keep your settings locally |
| `scripting` | read an open Gmail tab (fallback) |

## Development

```
manifest.json
icons/
src/
  lib/shared.js   question matching, Atom parsing, OTP extraction (pure, tested)
  content.js      drives the ERP login page
  background.js   service worker: finds the OTP in Gmail
  options.*       settings page
  popup.*         toolbar popup
tests/shared.test.js
```

Run tests (Node 18+):

```
node --test tests/shared.test.js
```

If ERP changes its login page, the field ids used are `user_id`, `password`, `question`,
`answer`, `getotp`, `email_otp1` and `loginFormSubmitButton` (in `src/content.js`).

## Disclaimer

Unofficial and not affiliated with IIT Kharagpur. Use it on your own account, at your own risk.

## License

MIT
