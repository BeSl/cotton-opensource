# Cotton Call 💜

[![Chat](https://img.shields.io/badge/chat-cotton-4A26BA)](https://cotton.chat/community)
[![License](https://img.shields.io/github/license/cotton-messenger/cotton)](LICENSE-AGPL-3.0)
[![Codecov](https://img.shields.io/codecov/c/github/cotton-messenger/cotton)](https://app.codecov.io/gh/cotton-messenger/cotton)

[🎬 Live Demo 🎬](https://call.cotton.chat)

**Cotton Call** - Native voice and video calling solution for Cotton Messenger.
Built with **WebRTC** for secure, high-quality calls.

## 📌 Overview

**Cotton Call** is the voice and video calling component of Cotton Messenger, designed for 
**secure**, **scalable**, and **privacy-respecting** real-time communication. Built with 
**WebRTC** and **LiveKit** backend for optimal performance.

![A demo of Cotton Call with six people](demo.gif)

You can find the latest development version continuously deployed to
[call.cotton.chat](https://call.cotton.chat/).

## ✨ Key Features

✅ **Secure & Private** – End-to-end encrypted calls  
✅ **High Quality** – Crystal clear audio and HD video  
✅ **Scalable** – Supports large group calls via SFU  
✅ **Cross-Platform** – Works on web, desktop, and mobile  
✅ **WebRTC-based** – No additional software required  
✅ **Raise Hand** – Signal when you want to speak  
✅ **Emoji Reactions** – React with 👍️ 🎉 👏 🤘  
✅ **Screen Sharing** – Share your screen with participants  
✅ **Beautiful UI** – Modern purple gradient theme with dark mode

## 🚀 Quick Start

### Try It Now

Visit [call.cotton.chat](https://call.cotton.chat) to start a call instantly.

### Embed in Your App

```html
<iframe
  src="https://call.cotton.chat/room/your-room-id"
  allow="camera; microphone; display-capture"
  style="width: 100%; height: 100vh; border: none;"
></iframe>
```

### Self-Hosting

```bash
# Clone the repository
git clone https://github.com/cotton-messenger/cotton.git
cd cotton/call

# Install dependencies
yarn install

# Configure
cp config/config.sample.json public/config.json
# Edit public/config.json with your settings

# Start development server
yarn dev

# Build for production
yarn build
```

## 🛠️ Development

### Prerequisites

- Node.js 22+
- Yarn 4+
- LiveKit server (for backend)

### Setup

```bash
# Install dependencies
yarn install

# Start backend services (optional, for local development)
yarn backend

# Start development server
yarn dev
```

The app will be available at `https://localhost:3000`.

### Configuration

Create `public/config.json`:

```json
{
  "default_server_config": {
    "m.homeserver": {
      "base_url": "https://cotton.chat"
    }
  },
  "livekit": {
    "livekit_service_url": "https://livekit.cotton.chat"
  }
}
```

## 📦 Deployment

### Docker

```bash
# Build image
docker build -t cotton-call .

# Run container
docker run -d -p 3001:80 cotton-call
```

### Docker Compose

```yaml
version: '3.8'
services:
  cotton-call:
    image: cotton/cotton-call:latest
    ports:
      - "3001:80"
    environment:
      - COTTON_API_URL=https://cotton.chat
```

### Static Hosting

Build and deploy to any static hosting service:

```bash
yarn build
# Upload dist/ folder to your hosting provider
```

## 🎨 Customization

### Theming

Cotton Call uses CSS custom properties for theming. Override in your config:

```css
:root {
  --cotton-primary: #4A26BA;
  --cotton-primary-light: #D6B6FF;
  --cotton-gradient: linear-gradient(135deg, #4A26BA 0%, #D6B6FF 100%);
}
```

### Branding

Update `public/config.json`:

```json
{
  "brand": "Your Brand",
  "logo_url": "https://your-domain.com/logo.svg",
  "theme": {
    "primary_color": "#4A26BA",
    "secondary_color": "#D6B6FF"
  }
}
```

## 🧪 Testing

```bash
# Run unit tests
yarn test

# Run E2E tests
yarn test:playwright

# Run tests in watch mode
yarn test:watch
```

## 📖 Documentation

- [Architecture](./docs/README.md)
- [Self-Hosting Guide](./docs/self-hosting.md)
- [URL Parameters](./docs/url-params.md)
- [Controls](./docs/controls.md)

## 🤝 Contributing

We welcome contributions! Please see [CONTRIBUTING.md](../CONTRIBUTING.md) for details.

## 📄 License

Cotton Call is dual-licensed:

- **Apache License 2.0** - For open source use
- **Commercial License** - For proprietary/commercial use

See [LICENSE](LICENSE-AGPL-3.0) for details.

## 🌟 Community

- 💬 [Community Chat](https://cotton.chat/community)
- 🐛 [Issue Tracker](https://github.com/cotton-messenger/cotton/issues)
- 📧 [Email Support](mailto:support@cotton.chat)

---

**Made with 💜 by the Cotton team**

## 🚀 Deployment & Packaging Options

Element Call is developed using the
[Matrix js-sdk](https://github.com/matrix-org/matrix-js-sdk) with Matroska mode.
This allows the app to run either as a Standalone App directly connected to a
homeserver with login interfaces or it can be used as a widget within a Matrix
client.

### 🖥️ Standalone Mode

<p align="center">
  <img src="./docs/element_call_standalone.drawio.png" alt="Element Call in Standalone Mode">
</p>

In Standalone mode, Element Call operates as an independent, full-featured video
conferencing web application, enabling users to join or host calls without
requiring a separate Matrix client.

### 📲 In-App Calling (Widget Mode in Messenger Apps)

When used as a widget 🧩, Element Call is solely responsible on the core calling
functionality (MatrixRTC). Authentication, event handling, and room state
updates (via the Client-Server API) are handled by the hosting client.
Communication between Element Call and the client is managed through the widget
API.

<p align="center">
  <img src="./docs/element_call_widget.drawio.png" alt="Element Call in Widget Mode">
</p>

Element Call can be embedded as a widget inside apps like
[**Element Web**](https://github.com/element-hq/element-web) or **Element X
([iOS](https://github.com/element-hq/element-x-ios),
[Android](https://github.com/element-hq/element-x-android))**, bringing
**MatrixRTC** capabilities to messenger apps for seamless decentralized video
and voice calls within Matrix rooms.

> [!IMPORTANT]
> Embedded packaging is recommended for Element Call in widget mode!

### 📦 Element Call Packaging

Element Call offers two packaging options: one for standalone or widget
deployment, and another for seamless widget-based integration into messenger
apps. Below is an overview of each option.

**Full Package** – Supports both **Standalone** and **Widget** mode. It is
hosted as a static web page and can be accessed via a URL when used as a widget.

<p align="center">
  <img src="./docs/full_package.drawio.png" alt="Element Call Full Package">
</p>

**Embedded Package** – Designed specifically for **Widget mode** only. It is
bundled with a messenger app for seamless integration and this is the
recommended method for embedding Element Call.

<p align="center">
  <img src="./docs/embedded_package.drawio.png" alt="Element Call Embedded Package">
</p>

For more details on the packages, see the
[Embedded vs. Standalone Guide](./docs/embedded-standalone.md).

## 🛠️ Self-Hosting

For operating and deploying Element Call on your own server, refer to the
[**Self-Hosting Guide**](./docs/self-hosting.md).

## 🧭 MatrixRTC Backend Discovery and Selection

For proper Element Call operation each site deployment needs a MatrixRTC backend
setup as outlined in the [Self-Hosting](#self-hosting). A typical federated site
deployment for three different sites A, B and C is depicted below.

<p align="center">
  <img src="./docs/Federated_Setup.drawio.png" alt="Element Call federated setup">
</p>

### Backend Discovery

MatrixRTC backend (according to
[MSC4143](https://github.com/matrix-org/matrix-spec-proposals/pull/4143)) is
announced by the Matrix site's `.well-known/matrix/client` file and discovered
via the `org.matrix.msc4143.rtc_foci` key, e.g.:

```json
"org.matrix.msc4143.rtc_foci": [
    {
        "type": "livekit",
        "livekit_service_url": "https://matrix-rtc.example.com/livekit/jwt"
    },
]
```

where the format for MatrixRTC using LiveKit backend is defined in
[MSC4195](https://github.com/hughns/matrix-spec-proposals/blob/hughns/matrixrtc-livekit/proposals/4195-matrixrtc-livekit.md).
In the example above Matrix clients do discover a focus of type `livekit` which
points them to a [MatrixRTC Authorization Service](https://github.com/element-hq/lk-jwt-service)
via `livekit_service_url`.

### Backend Selection

- Each call participant proposes their discovered MatrixRTC backend from
  `org.matrix.msc4143.rtc_foci` in their `org.matrix.msc3401.call.member` state event.
- For **LiveKit** MatrixRTC backend
  ([MSC4195](https://github.com/hughns/matrix-spec-proposals/blob/hughns/matrixrtc-livekit/proposals/4195-matrixrtc-livekit.md)),
  the **first participant who joined the call** defines via the `foci_preferred`
  key in their `org.matrix.msc3401.call.member` which actual MatrixRTC backend
  will be used for this call.
- During the actual call join flow, the **[MatrixRTC Authorization Service](https://github.com/element-hq/lk-jwt-service)**
  provides the client with the **LiveKit SFU WebSocket URL** and an
  **access JWT token** in order to exchange media via WebRTC.

The example below illustrates how backend selection works across **Matrix
federation**, using the setup from sites A, B, and C. It demonstrates backend
selection for **Matrix rooms 123 and 456**, which include users from different
homeservers.

<p align="center">
  <img src="./docs/SFU_selection.drawio.png" alt="Element Call SFU selection over Matrix federation">
</p>

## 🌍 Translation

If you'd like to help translate Element Call, head over to
[Localazy](https://localazy.com/p/element-call). You're also encouraged to join
the [Element Translators](https://matrix.to/#/#translators:element.io) space to
discuss and coordinate translation efforts.

## 🛠️ Development

### Frontend

To get started clone and set up this project:

```sh
git clone https://github.com/element-hq/element-call.git
cd element-call
corepack enable
yarn
```

To use it, create a local config by, e.g.,
`cp ./config/config.devenv.json ./public/config.json` and adapt it if necessary.
The `config.devenv.json` config should work with the backend development
environment as outlined in the next section out of box.

You're now ready to launch the development server:

```sh
yarn dev
```

See also:

- [Developing with linked packages](./linking.md)

### Backend

A docker compose file `dev-backend-docker-compose.yml` is provided to start the
whole stack of components which is required for a local development environment
including federation:

- Minimum Synapse Setup (servernameis: `synapse.m.localhost`, `synapse.othersite.m.localhost`)
- MatrixRTC Authorization Service (Note requires Federation API and hence a TLS reverse proxy)
- Minimum LiveKit SFU setup using dev defaults for config
- Minimum `localhost` Certificate Authority (CA) for Transport Layer Security (TLS)
  - Hostnames: `m.localhost`, `*.m.localhost`, `*.othersite.m.localhost`
  - Add [./backend/dev_tls_local-ca.crt](./backend/dev_tls_local-ca.crt) to your web browsers trusted
    certificates
- Minimum TLS reverse proxy for
  - Synapse homeserver: `synapse.m.localhost` and `synapse.othersite.m.localhost`
  - MatrixRTC backend: `matrix-rtc.m.localhost` and `matrix-rtc.othersite.m.localhost`
  - Local Element Call development `call.m.localhost` via `yarn dev --host `
  - Element Web `app.m.localhost` and `app.othersite.m.localhost`
  - Note certificates will expire on Thr, 20 September 2035 14:27:35 CEST

These use a test 'secret' published in this repository, so this must be used
only for local development and **_never be exposed to the public Internet._**

Run backend components:

```sh
yarn backend
# or  for podman-compose
# podman-compose -f dev-backend-docker-compose.yml up
```

> [!NOTE]
> To ensure your local development frontend functions properly, you’ll need to
> add certificate exceptions in your browser for `https://localhost:3000`,
> `https://matrix-rtc.m.localhost/livekit/jwt/healthz` and
> `https://synapse.m.localhost/.well-known/matrix/client`. This can be either
> done by adding the minimum localhost CA
> ([./backend/dev_tls_local-ca.crt](./backend/dev_tls_local-ca.crt)) to your web
> browsers trusted certificates or by simply copying and pasting each URL into
> your browser’s address bar and follow the prompts to add the exception.

### Playwright tests

Our Playwright tests run automatically as part of our CI along with our other
tests, on every pull request.

You may need to follow instructions to set up your development environment for
running Playwright by following
<https://playwright.dev/docs/browsers#install-browsers> and
<https://playwright.dev/docs/browsers#install-system-dependencies>.

However the Playwright tests are run, an element-call instance must be running
on https://localhost:3000 (this is configured in `playwright.config.ts`) - this
is what will be tested.

The local backend environment should be running for the test to work:
`yarn backend`

There are a few different ways to run the tests yourself. The simplest is to
run:

```shell
yarn run test:playwright
```

This will run the Playwright tests once, non-interactively.

There is a more user-friendly way to run the tests in interactive mode:

```shell
yarn run test:playwright:open
```

The easiest way to develop new test is to use the codegen feature of Playwright:

```shell
npx playwright codegen
```

This will record your action and write the test code for you. Use the tool bar
to test visibility, text content and clicking.

##### Investigate a failed test from the CI

In the failed action page, click on the failed job, then scroll down to the
`upload-artifact` step. You will find a link to download the zip report, as per:

```
Artifact playwright-report has been successfully uploaded! Final size is 1360358 bytes. Artifact ID is 2746265841
Artifact download URL: https://github.com/element-hq/element-call/actions/runs/13837660687/artifacts/2746265841
```

Unzip the report then use this command to open the report in your browser:

```shell
npx playwright show-report ~/Downloads/playwright-report/
```

Under the failed test there is a small icon looking like "3 columns" (next to
the test name file name), click on it to see the live screenshots/console
output.

### Test Coverage

<img src="https://codecov.io/github/element-hq/element-call/graphs/tree.svg?token=O6CFVKK6I1"></img>

### Add a new translation key

To add a new translation key you can do these steps:

1. Add the new key entry to the code where the new key is used:
   `t("some_new_key")`
1. Run `yarn i18n` to extract the new key and update the translation files. This
   will add a skeleton entry to the `locales/en/app.json` file:

   ```jsonc
   {
       ...
       "some_new_key": "",
       ...
   }
   ```

1. Update the skeleton entry in the `locales/en/app.json` file with the English
   translation:

   ```jsonc
   {
       ...
       "some_new_key": "Some new key",
       ...
   }
   ```

## 📖 Documentation

Usage and other technical details about the project can be found here:

[**Docs**](./docs/README.md)

## 📝 Copyright & License

Copyright 2021-2025 New Vector Ltd

This software is dual-licensed by New Vector Ltd (Element). It can be used
either:

(1) for free under the terms of the GNU Affero General Public License (as
published by the Free Software Foundation, either version 3 of the License, or
(at your option) any later version); OR

(2) under the terms of a paid-for Element Commercial License agreement between
you and Element (the terms of which may vary depending on what you and Element
have agreed to). Unless required by applicable law or agreed to in writing,
software distributed under the Licenses is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied. See the
Licenses for the specific language governing permissions and limitations under
the Licenses.
