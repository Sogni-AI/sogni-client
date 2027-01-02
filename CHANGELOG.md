## Unreleased

- When the connection drops while a request is being sent, it is now sent again about 25 seconds after reconnecting instead of more than three minutes, for apps that set `retainFailureMessage`. Requests with a reference video or audio, with `promptExtend`, and encrypted ones, still wait the full time. If the first copy did arrive, nothing runs twice and the project is no longer reported as failed.
- After a request is sent again, the server now gets 30 seconds to check it before it counts as lost, instead of about 13. Requests that are slow to check get three minutes.

# [5.120.0](https://github.com/Sogni-AI/sogni-client/compare/v5.119.0...v5.120.0) (2027-01-01)


### Bug Fixes

* **video:** never quote a video for less time than it will render ([8329553](https://github.com/Sogni-AI/sogni-client/commit/83295539cc3d73a033a44ca99428bad2938fa3d4))


### Features

* **tools:** offer PixVerse V7 in the hosted video tools ([9b8d192](https://github.com/Sogni-AI/sogni-client/commit/9b8d192b506f82461e475f54dcb9edee22c05766))

# [5.119.0](https://github.com/Sogni-AI/sogni-client/compare/v5.118.0...v5.119.0) (2027-01-01)


### Features

* **video:** accept every PixVerse V7 short name in chat video tools ([#64](https://github.com/Sogni-AI/sogni-client/issues/64)) ([be32da8](https://github.com/Sogni-AI/sogni-client/commit/be32da8a697a46df55e4a9448d451e021a7bb8bd))

# [5.118.0](https://github.com/Sogni-AI/sogni-client/compare/v5.117.0...v5.118.0) (2026-12-30)


### Features

* **video:** support MiniMax H3 Singularity V3 alongside Prism V2 ([7469022](https://github.com/Sogni-AI/sogni-client/commit/746902277d968fdc6e4954cad1de7ccfa3f8ecc6))

# [5.117.0](https://github.com/Sogni-AI/sogni-client/compare/v5.116.0...v5.117.0) (2026-12-29)


### Bug Fixes

* **deps:** bump @sogni-ai/sogni-protocol to 1.0.0-alpha.77 ([624e7f4](https://github.com/Sogni-AI/sogni-client/commit/624e7f49b6cd38d003752325a0f2072f45e32e05))


### Features

* **video:** add optional forecastCache parameter for MiniMax H3 ([3eb10b2](https://github.com/Sogni-AI/sogni-client/commit/3eb10b27127d6a38b66bd0744b3821bcc4657e70))

# [5.116.0](https://github.com/Sogni-AI/sogni-client/compare/v5.115.0...v5.116.0) (2026-12-29)


### Features

* **video:** expose alignReferenceVideoAudio and fix H3 reuse validation ([03aa813](https://github.com/Sogni-AI/sogni-client/commit/03aa8138b12c69b88566d47157aa3d714b0b0c09))

# [5.115.0](https://github.com/Sogni-AI/sogni-client/compare/v5.114.0...v5.115.0) (2026-12-28)


### Features

* **projects:** support loraCount and surcharge metadata on estimates ([b54c08a](https://github.com/Sogni-AI/sogni-client/commit/b54c08a8eaab6ba537cca9f3274ce2c2d1e6ad93))

# [5.114.0](https://github.com/Sogni-AI/sogni-client/compare/v5.113.1...v5.114.0) (2026-12-28)


### Features

* **projects:** add similarityBoost and sessionId to Seed TTS speechOptions ([5efb1d0](https://github.com/Sogni-AI/sogni-client/commit/5efb1d0d25c97b04216270ef8582753634cea349))

## [5.113.1](https://github.com/Sogni-AI/sogni-client/compare/v5.113.0...v5.113.1) (2026-12-25)


### Bug Fixes

* **socket:** deliver the frames received before a close ([#61](https://github.com/Sogni-AI/sogni-client/issues/61)) ([68d3ed9](https://github.com/Sogni-AI/sogni-client/commit/68d3ed9b6eab0772373d15c69f92f97846dd1369))

# [5.113.0](https://github.com/Sogni-AI/sogni-client/compare/v5.112.1...v5.113.0) (2026-12-24)


### Features

* **video:** add PixVerse V7 (pixverse-v7) model support ([1371022](https://github.com/Sogni-AI/sogni-client/commit/13710229a777ec13ce3cdc261817cb9d2d006be2))

## [5.112.1](https://github.com/Sogni-AI/sogni-client/compare/v5.112.0...v5.112.1) (2026-12-23)


### Bug Fixes

* **deps:** bump sogni-protocol to 1.0.0-alpha.75 ([#55](https://github.com/Sogni-AI/sogni-client/issues/55)) ([27b602b](https://github.com/Sogni-AI/sogni-client/commit/27b602b9ecdccde325f22606dcd14604e121fa11))

# [5.112.0](https://github.com/Sogni-AI/sogni-client/compare/v5.111.0...v5.112.0) (2026-12-22)


### Features

* **seedance:** accept 480p on Seedance 2.6 Flash ([5dccd2e](https://github.com/Sogni-AI/sogni-client/commit/5dccd2ee60690f162bc4867e7353d454c7c1ccca)), closes [#566](https://github.com/Sogni-AI/sogni-client/issues/566)

# [5.111.0](https://github.com/Sogni-AI/sogni-client/compare/v5.110.0...v5.111.0) (2026-12-19)


### Bug Fixes

* **deps:** bump sogni-protocol to 1.0.0-alpha.74 ([288da00](https://github.com/Sogni-AI/sogni-client/commit/288da009ef365b26162dd276c3f34c8e8417ba96))
* **video:** align Seedance 2.6 sizing and hosted selectors ([624eae6](https://github.com/Sogni-AI/sogni-client/commit/624eae626159d26186b88d921ac19bdedacea786))
* **video:** name Seedance 2.6 in export and task-type wording ([96ae185](https://github.com/Sogni-AI/sogni-client/commit/96ae1853e6a788cc1dae389f72c6a467a570449a))


### Features

* **video:** add Seedance 2.6, Flash, and Uncensored model support ([e7d4173](https://github.com/Sogni-AI/sogni-client/commit/e7d4173ce912024451efdc1638f3112148ab269e))

# [5.110.0](https://github.com/Sogni-AI/sogni-client/compare/v5.109.0...v5.110.0) (2026-12-18)


### Features

* **projects:** add opt-in seamlessTiling option for supported models ([#51](https://github.com/Sogni-AI/sogni-client/issues/51)) ([f214257](https://github.com/Sogni-AI/sogni-client/commit/f2142578ff97d4497f8baa55d75c54ea79bc7d31))

# [5.109.0](https://github.com/Sogni-AI/sogni-client/compare/v5.108.0...v5.109.0) (2026-12-16)


### Bug Fixes

* **models:** add dark-beast-krea V2 edit aliases and example notes ([3da7599](https://github.com/Sogni-AI/sogni-client/commit/3da75991a89da425357ee463ff7a33d0791429be))


### Features

* **models:** add Krea 2 Identity & General Edit V2 and Dark Beast V2 ([6a86ca6](https://github.com/Sogni-AI/sogni-client/commit/6a86ca66117afb96d52a39a733e6bfa69941254a))

# [5.108.0](https://github.com/Sogni-AI/sogni-client/compare/v5.107.0...v5.108.0) (2026-12-15)


### Features

* **audio:** add opt-in fullText voice-clone conditioning ([05d1826](https://github.com/Sogni-AI/sogni-client/commit/05d1826a4c69f0a47846b8b25228387e0bf9d90b))

# [5.107.0](https://github.com/Sogni-AI/sogni-client/compare/v5.106.0...v5.107.0) (2026-12-14)


### Features

* **projects:** fallback blocked R2 direct uploads to AWS S3 ([afa3b2d](https://github.com/Sogni-AI/sogni-client/commit/afa3b2d102ec8c2817a5c4a1b29ff342f086c119))

# [5.106.0](https://github.com/Sogni-AI/sogni-client/compare/v5.105.1...v5.106.0) (2026-12-12)


### Bug Fixes

* **account:** report authMethods as updated only when the methods change ([0312cac](https://github.com/Sogni-AI/sogni-client/commit/0312cac23844bbe7db36bcc08ce5a34341196306))


### Features

* **account:** add SSO login, signup, and linking for Google/Apple ([66a5770](https://github.com/Sogni-AI/sogni-client/commit/66a5770d1d1100ce738e768b5f9ca4a741a958d3))
* **account:** name the server's SSO feature switches in the SDK docs ([8887e80](https://github.com/Sogni-AI/sogni-client/commit/8887e80c07475a501a8f37b748d52a400f05d984))
* **account:** send username on login and type the 189/190 guidance codes ([3570650](https://github.com/Sogni-AI/sogni-client/commit/3570650aeb1cb7c56854ad4e64abe49da7a2e686))
* **sso:** optional password on ssoSignup ([7e2b7b9](https://github.com/Sogni-AI/sogni-client/commit/7e2b7b9467662c3df057e3bb634d569161b4237e))

## [5.105.1](https://github.com/Sogni-AI/sogni-client/compare/v5.105.0...v5.105.1) (2026-12-12)


### Bug Fixes

* **video:** reject images and audio for HappyWan extend ([f82d86d](https://github.com/Sogni-AI/sogni-client/commit/f82d86d9a9b54f7eda17f3ad0bdcb5cd27d313aa))

# [5.105.0](https://github.com/Sogni-AI/sogni-client/compare/v5.104.0...v5.105.0) (2026-12-10)


### Bug Fixes

* **video:** reject promptExtend on promptless video upscaler models ([1638d56](https://github.com/Sogni-AI/sogni-client/commit/1638d566f77ac1d8d71c35ba5c9dabf085e64bfb))


### Features

* **video:** surface unified promptExtend and promptExtendModel options ([248c63b](https://github.com/Sogni-AI/sogni-client/commit/248c63bcb31cf1e6f79d905c4dc9776fb9761c4f))

# [5.104.0](https://github.com/Sogni-AI/sogni-client/compare/v5.103.0...v5.104.0) (2026-12-09)


### Features

* **video:** add HappyWan Uncensored and Prime Uncensored support ([17467e3](https://github.com/Sogni-AI/sogni-client/commit/17467e3b68ee449b8d6d55c9d3dca6590ed68b38))

# [5.103.0](https://github.com/Sogni-AI/sogni-client/compare/v5.102.0...v5.103.0) (2026-12-07)


### Bug Fixes

* **deps:** bump @sogni-ai/sogni-protocol to 1.0.0-alpha.71 and sync parity ([02dc8c1](https://github.com/Sogni-AI/sogni-client/commit/02dc8c1e69e025ce4ad9ff8c8e33b2fbabdec967))
* **video:** forward HappyWan estimate task type, fix ChatTools routing, and align schemas ([cb2f2f8](https://github.com/Sogni-AI/sogni-client/commit/cb2f2f8c03a9234775f49d484371c4cc2447542f))


### Features

* **video:** add HappyWan and HappyWan Prime model support ([79694d5](https://github.com/Sogni-AI/sogni-client/commit/79694d594e8d05da3ddc60b39724cf664fb3edb2))

# [5.102.0](https://github.com/Sogni-AI/sogni-client/compare/v5.101.0...v5.102.0) (2026-12-07)


### Features

* **projects:** add opt-in controlNet.preserveAudio for MiniMax H3 Control ([c99918c](https://github.com/Sogni-AI/sogni-client/commit/c99918c1efa7cf3abdb92c9a4d4cc7fd1db223b9))

# [5.101.0](https://github.com/Sogni-AI/sogni-client/compare/v5.100.0...v5.101.0) (2026-12-07)


### Features

* **minimax-h3:** support opt-in video extension on MiniMax H3 Prism ([b919b6f](https://github.com/Sogni-AI/sogni-client/commit/b919b6f78f49bf69d04d19ef2775cda588f083ba))

# [5.100.0](https://github.com/Sogni-AI/sogni-client/compare/v5.99.0...v5.100.0) (2026-12-05)


### Features

* **projects:** support Ming Image 0.2 Design opaque single-image edit mode ([7e2cc38](https://github.com/Sogni-AI/sogni-client/commit/7e2cc38df56765e8d796802fedf9c407ef661da3))

# [5.99.0](https://github.com/Sogni-AI/sogni-client/compare/v5.98.0...v5.99.0) (2026-12-04)


### Bug Fixes

* **deps:** bump @sogni-ai/sogni-protocol to 1.0.0-alpha.70 and sync parity ([838be09](https://github.com/Sogni-AI/sogni-client/commit/838be09f96bd514376df220080945dbbd7874043))


### Features

* **chat:** expose SogniTools.segmentVideo and opt-in SogniTools.generateAudio ([f8d2b6f](https://github.com/Sogni-AI/sogni-client/commit/f8d2b6f826febbe15772409551fdf0451f1dda11))

# [5.98.0](https://github.com/Sogni-AI/sogni-client/compare/v5.97.1...v5.98.0) (2026-12-04)


### Bug Fixes

* **chat:** sync hosted tool alias parity snapshot for protocol alpha.69 ([6ae4462](https://github.com/Sogni-AI/sogni-client/commit/6ae446201b8247526ed8f8b41f7f79cdf8b2f09f))
* **deps:** bump @sogni-ai/sogni-protocol to 1.0.0-alpha.69 and scrub vendor text ([f9b2dd1](https://github.com/Sogni-AI/sogni-client/commit/f9b2dd1d6f5e3fbc943e5428504b5bdc9a23044f))
* **projects:** advertise reliable Seedance image consent errors ([d84efa1](https://github.com/Sogni-AI/sogni-client/commit/d84efa1f4bbcb239fa2189ddcef80ff0abca0669))
* **projects:** retain consent refusals before project registration ([2d60285](https://github.com/Sogni-AI/sogni-client/commit/2d602859d6ffcf93ae0f004aa7515b2b9caa393d))


### Features

* **audio:** choose an edition for seed audio dubbing ([75fa7df](https://github.com/Sogni-AI/sogni-client/commit/75fa7df29963868cb109923428e705e7e579356e))
* **audio:** quote dubbing and reopen scene artifacts ([889ad13](https://github.com/Sogni-AI/sogni-client/commit/889ad13e182ec7500713f1f1b0ad8e2ff0a8a049))
* **audio:** quote the maximum cost of a scene or track split ([233321a](https://github.com/Sogni-AI/sogni-client/commit/233321a2104230ec42def8ed27fa299fcd93e192))
* expose Seed speech recording and script options ([45d0065](https://github.com/Sogni-AI/sogni-client/commit/45d0065cf55231b102c76933d09edb20c59bb5c3))
* **projects:** quote Seed TTS by script length ([a5738b4](https://github.com/Sogni-AI/sogni-client/commit/a5738b40121fde9cfaec9f05c75a0a3a6a827a8d))
* request and retrieve captions on Seed speech jobs ([b107e27](https://github.com/Sogni-AI/sogni-client/commit/b107e27b34551d6a85e4fa9b840b3f41e93a94c2))
* **speech:** expose private voices and incremental audio ([0a615c5](https://github.com/Sogni-AI/sogni-client/commit/0a615c5e16b2ad4cf6c8b5324bd875c0209e5931))
* **speech:** support Seed TTS delivery controls ([46ae27d](https://github.com/Sogni-AI/sogni-client/commit/46ae27d62670139c43c0d30446ffd06757074ce8))

## [5.97.1](https://github.com/Sogni-AI/sogni-client/compare/v5.97.0...v5.97.1) (2026-12-04)


### Bug Fixes

* **uploads:** keep duplicate saved uploads from wedging both upload lanes ([2cbaff6](https://github.com/Sogni-AI/sogni-client/commit/2cbaff6f7e273d96f49e7bde2ef3c5dd0dc18ea1))

# [5.97.0](https://github.com/Sogni-AI/sogni-client/compare/v5.96.1...v5.97.0) (2026-12-04)


### Features

* **projects:** allow opting out of automatic saved uploads ([6730e0d](https://github.com/Sogni-AI/sogni-client/commit/6730e0d466897ed15ef3504756255bfb93f61005))

## [5.96.1](https://github.com/Sogni-AI/sogni-client/compare/v5.96.0...v5.96.1) (2026-12-03)


### Bug Fixes

* **render:** preserve the latest public Socket handshake ([e2759dd](https://github.com/Sogni-AI/sogni-client/commit/e2759dd61b7ef9c176a759ab7f29ac4972b2c213))
* **render:** retain approval on enrolled video requests ([11ef53b](https://github.com/Sogni-AI/sogni-client/commit/11ef53b72b4e066140ce9a5db9175eeaa8817bf6))

# [5.96.0](https://github.com/Sogni-AI/sogni-client/compare/v5.95.1...v5.96.0) (2026-12-03)


### Features

* **projects:** add an opt-in refresh for cached model options ([05541ab](https://github.com/Sogni-AI/sogni-client/commit/05541abe9f165f2ac83f398e1fca76320faf12b9))

## [5.95.1](https://github.com/Sogni-AI/sogni-client/compare/v5.95.0...v5.95.1) (2026-12-03)


### Bug Fixes

* **projects:** keep layer descriptions out of estimate URLs ([7176213](https://github.com/Sogni-AI/sogni-client/commit/7176213d86834eeeea585f3801c19dcfc560f19b))
* **projects:** validate encoded layer names before quoting ([40f79ef](https://github.com/Sogni-AI/sogni-client/commit/40f79ef3f20f02fc549b0dc85ad2b6d5f7ef394d))

# [5.95.0](https://github.com/Sogni-AI/sogni-client/compare/v5.94.0...v5.95.0) (2026-12-02)


### Bug Fixes

* **deps:** pin protocol alpha.68 for Ming image layer decomposition ([231731b](https://github.com/Sogni-AI/sogni-client/commit/231731b333ddf72ab9efbe818be9e9837e5fbed4))
* **projects:** read qualified layer counts from the model tier ([1ed77f1](https://github.com/Sogni-AI/sogni-client/commit/1ed77f104ba485f298cc943362b6f97495464180))


### Features

* **projects:** expose available Ming layer controls ([ef7a8a5](https://github.com/Sogni-AI/sogni-client/commit/ef7a8a5ce5f8e245f06ebb3243dc99f766880a49))
* **projects:** support image layer decomposition ([60dafd2](https://github.com/Sogni-AI/sogni-client/commit/60dafd2c4d11679082e148d137d2952de19432ea))

# [5.94.0](https://github.com/Sogni-AI/sogni-client/compare/v5.93.0...v5.94.0) (2026-12-02)


### Features

* **video:** support opt-in MiniMax H3 Control requests ([58e8d83](https://github.com/Sogni-AI/sogni-client/commit/58e8d83723ae10c2eadfe4522f532a1863e61fc9))

# [5.93.0](https://github.com/Sogni-AI/sogni-client/compare/v5.92.0...v5.93.0) (2026-12-02)


### Bug Fixes

* **chat:** refuse direct Ming image inputs and off-grid canvases ([3b12462](https://github.com/Sogni-AI/sogni-client/commit/3b12462a07f7aa794a40b90a9926e3bc140b8b94))
* **docs:** type-check the Kandinsky upscale example ([f88fa6e](https://github.com/Sogni-AI/sogni-client/commit/f88fa6e4524a27e218f54360fccd84c30e9d3924))
* **examples:** quote the fixed Ming image recipe ([839831d](https://github.com/Sogni-AI/sogni-client/commit/839831df60391ad765698106511484c460c83f5f))
* **ming:** match the socket's 512 to 1536 pixel side limits ([3745c56](https://github.com/Sogni-AI/sogni-client/commit/3745c560c32faec6dabe9106acb594cd2fb26130))
* **projects:** enhance Kandinsky results at their delivered size ([2b71342](https://github.com/Sogni-AI/sogni-client/commit/2b71342ea2b2772abf69a81030ea9cb3abba5685))
* **projects:** keep Ming and Steppe opt-in and send Ming's fixed recipe ([32fd54f](https://github.com/Sogni-AI/sogni-client/commit/32fd54f6a04264eaa52fe997840f139ba3b207cc))
* **projects:** preserve Pixal3D estimate compatibility ([e0bbf59](https://github.com/Sogni-AI/sogni-client/commit/e0bbf594e205e79fc2c75b1a89c955a268ca8665))
* **projects:** quote Ming at the recipe and canvas it submits ([4a0b13d](https://github.com/Sogni-AI/sogni-client/commit/4a0b13d49d726c245887337aa164091f6cdb4628))
* **types:** accept inferred string variants in image estimates ([c1b8358](https://github.com/Sogni-AI/sogni-client/commit/c1b835878dce7140ed7c310cbc2f489a3d2705db))


### Features

* **image:** support Kandinsky INT8 image enhancement ([222fb63](https://github.com/Sogni-AI/sogni-client/commit/222fb633295c0921b63e4e9a47310565d40fd871))
* **image:** support MOSS Steppe generation ([acd017a](https://github.com/Sogni-AI/sogni-client/commit/acd017a475c7134fc7837b7e3f3bd2154afd4913))
* **projects:** support opt-in Ming design image requests ([c3429eb](https://github.com/Sogni-AI/sogni-client/commit/c3429eb1b38e46c0b38a4ba6cfb5d41ab0a058fa))

# [5.92.0](https://github.com/Sogni-AI/sogni-client/compare/v5.91.2...v5.92.0) (2026-12-01)


### Features

* **account:** say where an emailed sign-in code went on TwoFactorRequiredError ([302bf97](https://github.com/Sogni-AI/sogni-client/commit/302bf97a609f804dcdbacd0a56a6965fe37d781c))

## [5.91.2](https://github.com/Sogni-AI/sogni-client/compare/v5.91.1...v5.91.2) (2026-11-29)


### Bug Fixes

* **projects:** deliver admission retries across browser versions ([42edf3d](https://github.com/Sogni-AI/sogni-client/commit/42edf3da701941407cfb755f57579c22aca54317))
* **projects:** preserve sessions during submission recovery ([645717b](https://github.com/Sogni-AI/sogni-client/commit/645717b11f14835c3ba5b4187a8fe5c3f81a3436))
* **projects:** recover missing submissions across browser connections ([1a74235](https://github.com/Sogni-AI/sogni-client/commit/1a74235b73b209e8ec5e8a77ca59027b26e853b7))

## [5.91.1](https://github.com/Sogni-AI/sogni-client/compare/v5.91.0...v5.91.1) (2026-11-29)


### Bug Fixes

* **projects:** resend a restart refusal that arrives during submission ([721436c](https://github.com/Sogni-AI/sogni-client/commit/721436ccae3e6ebcf06b49e81a9d2f0f97a3f1c2))
* **socket:** keep submissions on a writable connection ([07f7803](https://github.com/Sogni-AI/sogni-client/commit/07f78031827067c82a0fd9c734fd15bacfc9abae))

# [5.91.0](https://github.com/Sogni-AI/sogni-client/compare/v5.90.1...v5.91.0) (2026-11-28)


### Features

* **seedream:** add standard image models and 4K sizes ([4af9389](https://github.com/Sogni-AI/sogni-client/commit/4af9389a196fd5491dc8c9df1fe643b9d83e55e8))
* **seedream:** route a bare seedream name to filtered 5.5 ([2bced1a](https://github.com/Sogni-AI/sogni-client/commit/2bced1ab1ac95e81d8938788226bb9bdd064c5b2))

## [5.90.1](https://github.com/Sogni-AI/sogni-client/compare/v5.90.0...v5.90.1) (2026-11-27)


### Bug Fixes

* **client:** validate token amounts, encode project ids, and add user-asset media hosts ([375ce9d](https://github.com/Sogni-AI/sogni-client/commit/375ce9d3d1894c3c4cf66513f4a63d10d8e361a0))

# [5.90.0](https://github.com/Sogni-AI/sogni-client/compare/v5.89.0...v5.90.0) (2026-11-25)


### Bug Fixes

* **browser:** apply peer account updates once ([cbc082f](https://github.com/Sogni-AI/sogni-client/commit/cbc082f23d879ed52fdc424f7bf0f46a0b85fb6d))
* **deps:** pin protocol alpha.67 for Flash Uncensored and Wan ([a728bab](https://github.com/Sogni-AI/sogni-client/commit/a728babf9366a9afe3c00433a6a15ca8e973e013))
* **projects:** deprecate the wan video watermark option ([245c8a5](https://github.com/Sogni-AI/sogni-client/commit/245c8a57be1d0abad5bfbf1ab0249708053d0084))


### Features

* **video:** add the optional seedance flash variant ([fa7a73b](https://github.com/Sogni-AI/sogni-client/commit/fa7a73b717bb1b57c4ea8b36bce3d18d9c6cfc7d))
* **video:** add the optional seedance flash variant ([fc00d89](https://github.com/Sogni-AI/sogni-client/commit/fc00d89315693002fda428c8260b82e4c0fd05f3))
* **video:** add the optional seedance flash variant ([d05f8c1](https://github.com/Sogni-AI/sogni-client/commit/d05f8c1d90148a42a8c15b5d76a0a988ca85264e))

# [5.89.0](https://github.com/Sogni-AI/sogni-client/compare/v5.88.0...v5.89.0) (2026-11-25)


### Bug Fixes

* **deps:** pin protocol alpha.66 for the November 25 train ([c8fb7cd](https://github.com/Sogni-AI/sogni-client/commit/c8fb7cda870d872d52d98cc2b7c81b56ec8569da))
* **projects:** recover opted-in subscription refusal messages ([8f447ac](https://github.com/Sogni-AI/sogni-client/commit/8f447ac29e99f454951804bbca3e68d6a7d947c8))
* **sdk:** repair workflow cancellation and recover subscription refusals ([006e9a5](https://github.com/Sogni-AI/sogni-client/commit/006e9a599f43acde0fffcb919daa5fea329a4a45))
* **workflows:** send the JSON header when canceling a workflow ([d4fbe40](https://github.com/Sogni-AI/sogni-client/commit/d4fbe40bf31b73ef2807d1146256c9eaeb76c1a9))


### Features

* **video:** retire HappyHorse project and tool routing ([d0bf6ff](https://github.com/Sogni-AI/sogni-client/commit/d0bf6ffced345182023e42285f3dff1368f368f5))

# [5.88.0](https://github.com/Sogni-AI/sogni-client/compare/v5.87.0...v5.88.0) (2026-11-25)


### Features

* **account:** accept optional two-factor proof on withdraw ([#38](https://github.com/Sogni-AI/sogni-client/issues/38)) ([bae36f8](https://github.com/Sogni-AI/sogni-client/commit/bae36f84eca9e3325102f2bd57d9edb216fa7948))

# [5.87.0](https://github.com/Sogni-AI/sogni-client/compare/v5.86.2...v5.87.0) (2026-11-24)


### Features

* **video:** support Seedance 2.5 Flash generation ([02310b6](https://github.com/Sogni-AI/sogni-client/commit/02310b6da5303363d7b384be46d56d63aba12c35))

## [5.86.2](https://github.com/Sogni-AI/sogni-client/compare/v5.86.1...v5.86.2) (2026-11-21)


### Bug Fixes

* **account:** check permit fields before signing ([b891160](https://github.com/Sogni-AI/sogni-client/commit/b8911606045e8abc88b21f48720f5812aa515bce))
* **account:** read permit chain ids and approval deadlines as plain integers ([9681912](https://github.com/Sogni-AI/sogni-client/commit/9681912d0c8e33587209445efbf52f76618e9d60))
* **account:** read permit providers and approval deadlines as the API issues them ([f1b641b](https://github.com/Sogni-AI/sogni-client/commit/f1b641b8321513a7fdbd95ed2edad9c5a191141c))
* **rest:** follow authenticated Node redirects the way fetch does ([3c8b087](https://github.com/Sogni-AI/sogni-client/commit/3c8b0876f9b0dd10b2ebbe39306710ea44599c28))
* **rest:** keep credentials on the original origin across redirects ([09fab32](https://github.com/Sogni-AI/sogni-client/commit/09fab32f5c3f485194b8727a98dfd4258c61f5a9))

## [5.86.1](https://github.com/Sogni-AI/sogni-client/compare/v5.86.0...v5.86.1) (2026-11-19)


### Bug Fixes

* **video:** let seedance canvases below 480px through to the server ([c20227e](https://github.com/Sogni-AI/sogni-client/commit/c20227ef39ee65db287a5ca27d90e9cb0c49b414))

# [5.86.0](https://github.com/Sogni-AI/sogni-client/compare/v5.85.0...v5.86.0) (2026-11-17)


### Bug Fixes

* **deps:** take sogni-protocol 1.0.0-alpha.64 for Seedance 2.5 4K finals ([d863f90](https://github.com/Sogni-AI/sogni-client/commit/d863f9052c5392e5355849b4534be07d6a9c2d10))
* document that LTX pose control requires a reference image ([d63b641](https://github.com/Sogni-AI/sogni-client/commit/d63b641048f7baf9514efaf7d56b86a54ff05ea5))


### Features

* **video:** support explicit seedance 2.5 4k finals ([9fe0827](https://github.com/Sogni-AI/sogni-client/commit/9fe0827cabd5596560a6a4202dc6d41e9c9fe5aa))

# [5.85.0](https://github.com/Sogni-AI/sogni-client/compare/v5.84.2...v5.85.0) (2026-11-17)


### Features

* **video:** add optional Prism two-stage output ([80ba229](https://github.com/Sogni-AI/sogni-client/commit/80ba22955363fc8fe77a13dde17f6897b9f64ff6))

## [5.84.2](https://github.com/Sogni-AI/sogni-client/compare/v5.84.1...v5.84.2) (2026-11-15)


### Bug Fixes

* **projects:** refuse text in place of image bytes before uploading an image slot ([3c0d411](https://github.com/Sogni-AI/sogni-client/commit/3c0d411a2f92567048450a346c94df6feb0f544f))

## [5.84.1](https://github.com/Sogni-AI/sogni-client/compare/v5.84.0...v5.84.1) (2026-11-15)


### Bug Fixes

* **deps:** take sogni-protocol 1.0.0-alpha.63 for RelayVSR 1088 sources ([397eec3](https://github.com/Sogni-AI/sogni-client/commit/397eec3ac95026f16379e4fe6a6085d62e8e552f))

# [5.84.0](https://github.com/Sogni-AI/sogni-client/compare/v5.83.0...v5.84.0) (2026-11-15)


### Bug Fixes

* **chat:** keep FlashVSR's 2160 refusal in hosted tool validation ([e65764b](https://github.com/Sogni-AI/sogni-client/commit/e65764b71aee32607339b357fe37d509d1db4007))
* **chat:** validate an unknown upscale_video model as 5.83.0 did ([a00f0e7](https://github.com/Sogni-AI/sogni-client/commit/a00f0e70f3a35989fbdce69d0f2e090cbf46a69c))


### Features

* **minimax-h3:** add the MiniMax H3 Prism reference-to-video model id ([cda5219](https://github.com/Sogni-AI/sogni-client/commit/cda521925bde3eb95a6548b20b03ceea35f1d422))
* **video:** add RelayVSR video upscaling models ([a613f03](https://github.com/Sogni-AI/sogni-client/commit/a613f03ae0b76198e6e6c4c8fa19f3411f3d0f9a))
* **video:** refuse a RelayVSR output past 3840 on the long edge ([77261b9](https://github.com/Sogni-AI/sogni-client/commit/77261b9c0e0734ec020c58a6a79a073ebaf3a1d7))

# [5.83.0](https://github.com/Sogni-AI/sogni-client/compare/v5.82.0...v5.83.0) (2026-11-14)


### Features

* **changelog:** add sogni.changelog to read the public Sogni changelog ([68a264a](https://github.com/Sogni-AI/sogni-client/commit/68a264a2255e13af7b554b13eddea49b9bb223d3))

# [5.82.0](https://github.com/Sogni-AI/sogni-client/compare/v5.81.0...v5.82.0) (2026-11-13)


### Features

* **account:** add authenticator and passkey sign-in ([4420bb3](https://github.com/Sogni-AI/sogni-client/commit/4420bb3ef8c9f3669ade0480bb5cedbb2572d492))
* **media:** add optional media encryption ([ea7a618](https://github.com/Sogni-AI/sogni-client/commit/ea7a61882f2edc854a712b112ff30f91def701c0))

# [5.81.0](https://github.com/Sogni-AI/sogni-client/compare/v5.80.1...v5.81.0) (2026-11-13)


### Bug Fixes

* **projects:** name a switch request that never left the client ([6b85108](https://github.com/Sogni-AI/sogni-client/commit/6b8510839d6f6501db5fb6e8b2ead59cb7cfb21d))
* **projects:** report unknown switch outcomes instead of fake refusals ([736b0ad](https://github.com/Sogni-AI/sogni-client/commit/736b0ad56ddd46eb78d1941a67471ad255d662a8))
* **projects:** treat a not_found switch reply as an unknown outcome ([c1688f5](https://github.com/Sogni-AI/sogni-client/commit/c1688f5e89e2db9e5fd850825c81aacb2ce15f66))


### Features

* **projects:** expose the pay-as-you-go offer and Premium Spark switch ([672376b](https://github.com/Sogni-AI/sogni-client/commit/672376b92070d15935d030e7360ca2ce4597d271))
* **projects:** support seedream layer extraction ([a575eb9](https://github.com/Sogni-AI/sogni-client/commit/a575eb9d028bbda2f46a2f04b01e790f75fc3bd7))
* **seedream:** add Seedream 5.5 transparency, layer options and larger sizes ([0977330](https://github.com/Sogni-AI/sogni-client/commit/0977330bcdf38985b604b971346286ddf8f428bd))
* **seedream:** recognise Seedream 5.5 Uncensored as a Seedream model ([5f6235f](https://github.com/Sogni-AI/sogni-client/commit/5f6235f932fb3af4569314fe718c8c1617db55a1))

## [5.80.1](https://github.com/Sogni-AI/sogni-client/compare/v5.80.0...v5.80.1) (2026-11-10)


### Bug Fixes

* **deps:** patch vulnerable glob and minimatch build tools ([a6398d9](https://github.com/Sogni-AI/sogni-client/commit/a6398d97adfdd0bae776e8955ac8a42807b57953))

# [5.80.0](https://github.com/Sogni-AI/sogni-client/compare/v5.79.0...v5.80.0) (2026-11-10)


### Bug Fixes

* **deps:** pin protocol alpha.60 for reference GIF edit tools ([9d0ce71](https://github.com/Sogni-AI/sogni-client/commit/9d0ce71ed7f8da6a3c4b15e412ced45e9aa05c7d))
* **ids:** generate ids from the runtime's secure random source ([445d7bb](https://github.com/Sogni-AI/sogni-client/commit/445d7bbfa050413e447ae9b31d301ccc5ea843b0))
* **projects:** quote SAM 3 video objects and anchor memory ([ebd5466](https://github.com/Sogni-AI/sogni-client/commit/ebd546671147c3d6c8f3b8f8255f88057141d6f2))
* **projects:** validate video selection object indexes ([68d26f0](https://github.com/Sogni-AI/sogni-client/commit/68d26f0967bca7e2ee3406a196aff9f3a36fb972))


### Features

* **projects:** type and send opt-in SAM 3 video selection options ([706a81b](https://github.com/Sogni-AI/sogni-client/commit/706a81be8ac028a1f6a5db55556686c5e3d70afd))

# [5.79.0](https://github.com/Sogni-AI/sogni-client/compare/v5.78.0...v5.79.0) (2026-11-07)


### Features

* **images:** allow reference images for animated GIFs ([3dcc9ea](https://github.com/Sogni-AI/sogni-client/commit/3dcc9ea551dcc66b4b2478b59776173ff46e55a1))

# [5.78.0](https://github.com/Sogni-AI/sogni-client/compare/v5.77.0...v5.78.0) (2026-11-07)


### Bug Fixes

* **models:** type video selection options ([f096b2c](https://github.com/Sogni-AI/sogni-client/commit/f096b2c34e965f2d0d60b68790e3bd79727d4c84))


### Features

* support SAM 3 video selection masks ([d899c77](https://github.com/Sogni-AI/sogni-client/commit/d899c7728de23ef3460e312ae85bf2e6e44d51d3))

# [5.77.0](https://github.com/Sogni-AI/sogni-client/compare/v5.76.0...v5.77.0) (2026-11-07)


### Features

* **estimates:** add optional monthly capacity shares ([3236f0f](https://github.com/Sogni-AI/sogni-client/commit/3236f0f309710fe902a61e0a39912130693011e6))

# [5.76.0](https://github.com/Sogni-AI/sogni-client/compare/v5.75.2...v5.76.0) (2026-11-05)


### Features

* **video:** merge MiniMax H3 last-frame export ([64e64d7](https://github.com/Sogni-AI/sogni-client/commit/64e64d7cd2e384ddb377a83238903eb2e048636a))
* **video:** support MiniMax H3 last-frame exports ([f682e60](https://github.com/Sogni-AI/sogni-client/commit/f682e606f9dddce1ddb1af221d256eaeb787174f))

## [5.75.2](https://github.com/Sogni-AI/sogni-client/compare/v5.75.1...v5.75.2) (2026-11-05)


### Bug Fixes

* **account:** keep the member discount on socket plan updates ([a39a7f9](https://github.com/Sogni-AI/sogni-client/commit/a39a7f9f79a52e030d8d52cdf44220c0e867b7bd))

## [5.75.1](https://github.com/Sogni-AI/sogni-client/compare/v5.75.0...v5.75.1) (2026-11-05)


### Bug Fixes

* **tools:** expose gif guidance in public image tools ([f2d03ba](https://github.com/Sogni-AI/sogni-client/commit/f2d03bad36b75bc2412ee69d11e2950f01d14ea1))

# [5.75.0](https://github.com/Sogni-AI/sogni-client/compare/v5.74.1...v5.75.0) (2026-11-05)


### Bug Fixes

* **deps:** align published image generation contracts ([4031300](https://github.com/Sogni-AI/sogni-client/commit/40313009ff04ad810b527463c64558f612f900c9))
* **images:** validate complete animated gif sheets ([557ef08](https://github.com/Sogni-AI/sogni-client/commit/557ef0809f2859e9b7dfd15a4ff46498ea649350))


### Features

* **images:** integrate gpt image 2.6 generation ([eabcb22](https://github.com/Sogni-AI/sogni-client/commit/eabcb22fdbef0a7198b63c3bfd321ca79022995e))

## Unreleased

- Add GPT Image 2.6 Sunburst and Flare as explicit choices, with animated GIF generation, planning complexity, and annotation-guided still-image edits. GIF settings and quoted costs stay together through submission.

## [5.74.1](https://github.com/Sogni-AI/sogni-client/compare/v5.74.0...v5.74.1) (2026-11-04)


### Bug Fixes

* **deps:** align the published protocol contract ([ab079b0](https://github.com/Sogni-AI/sogni-client/commit/ab079b01b5504ca9a7009d392f296645de4ed4de))
* **deps:** align the published protocol contract ([768814d](https://github.com/Sogni-AI/sogni-client/commit/768814d92db5e2cc90e8fa7ec420488ca41a6f4f))

# [5.74.0](https://github.com/Sogni-AI/sogni-client/compare/v5.73.0...v5.74.0) (2026-11-04)


### Features

* **projects:** add Seedance 2.5 draft and 1080p finalize ([dba103b](https://github.com/Sogni-AI/sogni-client/commit/dba103b8393efe55299f580e56a72b7139b70736))

# [5.73.0](https://github.com/Sogni-AI/sogni-client/compare/v5.72.1...v5.73.0) (2026-11-02)


### Bug Fixes

* describe temporary monthly accounting confirmation ([97ef956](https://github.com/Sogni-AI/sogni-client/commit/97ef9564e693ae515e8c41f73f97fe61b510b7e2))


### Features

* add opt-in Unlimited priority mode ([f699949](https://github.com/Sogni-AI/sogni-client/commit/f699949c20ec6d77a2db340a3ea83b4e10fff580))
* retain Priority availability and history metadata ([7a65896](https://github.com/Sogni-AI/sogni-client/commit/7a658961b21aa99f9233dc86176e70694ddad6ef))

## [5.72.1](https://github.com/Sogni-AI/sogni-client/compare/v5.72.0...v5.72.1) (2026-11-02)


### Bug Fixes

* **deps:** align current protocol and client fixes ([9869858](https://github.com/Sogni-AI/sogni-client/commit/9869858da59d23968c7fec656fdc317bbd449780))
* **security:** patch cookie handling and release dependencies ([63c1bd7](https://github.com/Sogni-AI/sogni-client/commit/63c1bd7d503ffe132bf0c629e9554a2f00d800a8))
* **uploads:** serialize bindings for the same saved file ([d8fa6ab](https://github.com/Sogni-AI/sogni-client/commit/d8fa6ab59009e294e183939e91a46aa06a2c95f4))

# [5.72.0](https://github.com/Sogni-AI/sogni-client/compare/v5.71.1...v5.72.0) (2026-11-01)


### Features

* **account:** restore a deleted account when signing in ([4485a2c](https://github.com/Sogni-AI/sogni-client/commit/4485a2cf5bb3722f4c143439cad4ccd3139da24d))

## [5.71.1](https://github.com/Sogni-AI/sogni-client/compare/v5.71.0...v5.71.1) (2026-10-31)


### Bug Fixes

* **socket:** preserve browser message delivery order ([ac45f08](https://github.com/Sogni-AI/sogni-client/commit/ac45f085468bdd431a4757061cee2d598bf68861))

# [5.71.0](https://github.com/Sogni-AI/sogni-client/compare/v5.70.0...v5.71.0) (2026-10-31)


### Features

* **projects:** say why a failed project failed ([b02d2cd](https://github.com/Sogni-AI/sogni-client/commit/b02d2cd0c2f0afe9d243a22b6b826f0c2e38bf10))

# [5.70.0](https://github.com/Sogni-AI/sogni-client/compare/v5.69.1...v5.70.0) (2026-10-26)


### Features

* **video:** add opt-in MiniMax reference compression ([b6ef9a5](https://github.com/Sogni-AI/sogni-client/commit/b6ef9a581414a77f4ed56adf4d96779dc51488a7))

## [5.69.1](https://github.com/Sogni-AI/sogni-client/compare/v5.69.0...v5.69.1) (2026-10-23)


### Bug Fixes

* **deps:** use the published protocol alpha.55 artifacts ([e324505](https://github.com/Sogni-AI/sogni-client/commit/e3245054b1f07ae91d0798b09b79df9872abfd9b))

# [5.69.0](https://github.com/Sogni-AI/sogni-client/compare/v5.68.1...v5.69.0) (2026-10-22)


### Bug Fixes

* **deps:** use the published protocol alpha.54 artifacts ([499e689](https://github.com/Sogni-AI/sogni-client/commit/499e689846f54097599fa49f4672d6db4d3e99a0))


### Features

* **images:** add Seedream 5.0 Pro Uncensored image model ([fb6a00b](https://github.com/Sogni-AI/sogni-client/commit/fb6a00beea415ea4054917ace9e015f455555fe2))

## [5.68.1](https://github.com/Sogni-AI/sogni-client/compare/v5.68.0...v5.68.1) (2026-10-22)


### Bug Fixes

* **minimax-h3:** say FastH3 Reference takes Personal LoRAs ([8c5dbfe](https://github.com/Sogni-AI/sogni-client/commit/8c5dbfe4244e899d5446df000dbf72dba94696f0))

# [5.68.0](https://github.com/Sogni-AI/sogni-client/compare/v5.67.0...v5.68.0) (2026-10-21)


### Features

* **minimax-h3:** add FastH3 Reference reference-to-video model ids ([3625721](https://github.com/Sogni-AI/sogni-client/commit/362572133eeb7412c93e823da1a310fa25ef20c3))

# [5.67.0](https://github.com/Sogni-AI/sogni-client/compare/v5.66.0...v5.67.0) (2026-10-21)


### Bug Fixes

* **minimax-h3:** keep LightX2V Turbo out of video extension ([96edab1](https://github.com/Sogni-AI/sogni-client/commit/96edab12455aec779e53fa197c76f2ea1b96db32))


### Features

* **minimax-h3:** accept a source video on every H3 text-to-video tier ([5a8e858](https://github.com/Sogni-AI/sogni-client/commit/5a8e8586ed8ff2e64ba1f947ca80e95dd31f00d5))
* **minimax-h3:** accept a source video to extend a FastH3 clip ([74a8799](https://github.com/Sogni-AI/sogni-client/commit/74a87992295c0822b1952a1f57cdcf748efd1218))
* **minimax-h3:** choose an extension's delivery with extendOutput ([8d8b4b9](https://github.com/Sogni-AI/sogni-client/commit/8d8b4b96884cbcabf46906265f47f8622de898a6))

# [5.66.0](https://github.com/Sogni-AI/sogni-client/compare/v5.65.1...v5.66.0) (2026-10-19)


### Features

* **images:** support optional MOSS spatial scaling ([9f2f55d](https://github.com/Sogni-AI/sogni-client/commit/9f2f55dd6b52c41c7d20af9f6b9a36bce3b0961c))

## [5.65.1](https://github.com/Sogni-AI/sogni-client/compare/v5.65.0...v5.65.1) (2026-10-18)


### Bug Fixes

* **socket:** take over from a silent primary tab instead of forwarding to it ([4412936](https://github.com/Sogni-AI/sogni-client/commit/44129363f0f6f5924ac9ee9dd95262d43b93bb2f))

# [5.65.0](https://github.com/Sogni-AI/sogni-client/compare/v5.64.0...v5.65.0) (2026-10-18)


### Bug Fixes

* **deps:** consume published MOSS protocol definitions ([0c063bf](https://github.com/Sogni-AI/sogni-client/commit/0c063bf6efea753344596be45b77057a32ee46c5))
* **models:** refresh MOSS hosted schema parity receipt ([233fd09](https://github.com/Sogni-AI/sogni-client/commit/233fd09b61eacf3be9679a6e2c6a2d0b39612739))


### Features

* **models:** add MOSS generation presets and routing ([5a54e7b](https://github.com/Sogni-AI/sogni-client/commit/5a54e7bb806baa95a9b2cddb86b1c713f0cdd41b))

# [5.64.0](https://github.com/Sogni-AI/sogni-client/compare/v5.63.4...v5.64.0) (2026-10-17)


### Bug Fixes

* **deps:** take sogni-protocol 1.0.0-alpha.51 for FLUX 3 Image Klein ([d966182](https://github.com/Sogni-AI/sogni-client/commit/d9661820b0f7fbe98c7c6a9ddcd91893aabd9adf))


### Features

* **models:** accept up to 10 FLUX 3 Image Klein reference images ([8acd2de](https://github.com/Sogni-AI/sogni-client/commit/8acd2de446974afd02cf5106d299ea38947de6f5))
* **models:** allow FLUX 3 Image Klein up to 4096 px per side ([022dd4f](https://github.com/Sogni-AI/sogni-client/commit/022dd4f19d94c169b15a915d1f102a043e0561f1))
* **models:** route FLUX 3 Image Klein for image generation and edits ([ed8225f](https://github.com/Sogni-AI/sogni-client/commit/ed8225fd1cd255f3be8a7bd3c6ebd93e68bedbfb))

## [5.63.4](https://github.com/Sogni-AI/sogni-client/compare/v5.63.3...v5.63.4) (2026-10-16)


### Bug Fixes

* **projects:** start admission grace after request preparation ([2d9d99a](https://github.com/Sogni-AI/sogni-client/commit/2d9d99accdce4c897331b6a5ceefe05e3ec46c52))

## [5.63.3](https://github.com/Sogni-AI/sogni-client/compare/v5.63.2...v5.63.3) (2026-10-14)


### Bug Fixes

* **projects:** declare FLAC, Ogg and WebM reference files by their bytes ([4b03ac8](https://github.com/Sogni-AI/sogni-client/commit/4b03ac80ca792746fdfc69a60833cff9cf054702))

## [5.63.2](https://github.com/Sogni-AI/sogni-client/compare/v5.63.1...v5.63.2) (2026-10-12)


### Bug Fixes

* **auth:** sign out when a token refresh response has no token pair ([d25bf17](https://github.com/Sogni-AI/sogni-client/commit/d25bf17221b32e63e5213d138f64191eb303c7f2))

## [5.63.1](https://github.com/Sogni-AI/sogni-client/compare/v5.63.0...v5.63.1) (2026-10-10)


### Bug Fixes

* **projects:** preserve prompt expansion flag in project history ([c64838e](https://github.com/Sogni-AI/sogni-client/commit/c64838ef665752e90c1adecb7a078784960b1048))

# [5.63.0](https://github.com/Sogni-AI/sogni-client/compare/v5.62.0...v5.63.0) (2026-10-09)


### Features

* **video:** add Seedance 2.0 Mini Uncensored as its own model id ([028aca3](https://github.com/Sogni-AI/sogni-client/commit/028aca3a60d68af06654c5df7e2623cf09346c2d))

# [5.62.0](https://github.com/Sogni-AI/sogni-client/compare/v5.61.0...v5.62.0) (2026-10-09)


### Features

* **worlds:** hosted world builds on the SDK as worlds.builds ([531c039](https://github.com/Sogni-AI/sogni-client/commit/531c039134b65cad69bc56c442033b1c0ab9b29f))

# [5.61.0](https://github.com/Sogni-AI/sogni-client/compare/v5.60.8...v5.61.0) (2026-10-06)


### Features

* **errors:** export MODEL_NOT_YET_AVAILABLE_ERROR_CODE for socket error 4104 ([04514c6](https://github.com/Sogni-AI/sogni-client/commit/04514c6a889e8b0c525f58c10a53af652331f64e))
* **video:** add Seedance 2.5 Uncensored and the 4103 consent error ([6fba418](https://github.com/Sogni-AI/sogni-client/commit/6fba418c73c99683f7b309bfbd0784ebc565473e))
* **video:** rename Seedance 2.5 Uncensored to seedance-2-5-uncensored ([8051c5d](https://github.com/Sogni-AI/sogni-client/commit/8051c5d51e516a5205a2d86fbcebe9c2c59f50ac))

## [5.60.8](https://github.com/Sogni-AI/sogni-client/compare/v5.60.7...v5.60.8) (2026-10-05)


### Bug Fixes

* **media:** parse large data URIs without a regex over the payload ([1dc4cdf](https://github.com/Sogni-AI/sogni-client/commit/1dc4cdfba47baa0ca74aa6dd486a0480d67c1dc7))

## [5.60.7](https://github.com/Sogni-AI/sogni-client/compare/v5.60.6...v5.60.7) (2026-10-04)


### Bug Fixes

* **deps:** take sogni-protocol 1.0.0-alpha.47 for the MiniMax Music 3 default ([b2edbac](https://github.com/Sogni-AI/sogni-client/commit/b2edbac55d854d44380ee481c601226d4f98b5d7))

## [5.60.6](https://github.com/Sogni-AI/sogni-client/compare/v5.60.5...v5.60.6) (2026-10-04)


### Bug Fixes

* **socket:** stop the keep-alive ping from crashing a reconnecting client ([61eeae4](https://github.com/Sogni-AI/sogni-client/commit/61eeae49b733d4f4b2a42c3c880a805ef9da9064))

## [5.60.5](https://github.com/Sogni-AI/sogni-client/compare/v5.60.4...v5.60.5) (2026-10-04)


### Bug Fixes

* **client:** say a closed client ended a request, not an account change ([07c07eb](https://github.com/Sogni-AI/sogni-client/commit/07c07eb2cc3278ddfbea417c703552b3df548c63))

## [5.60.4](https://github.com/Sogni-AI/sogni-client/compare/v5.60.3...v5.60.4) (2026-10-04)


### Bug Fixes

* **projects:** preserve inconclusive recovery and isolate chat startup events ([fa279a6](https://github.com/Sogni-AI/sogni-client/commit/fa279a6662c5abb3173cf4cebd0e4c00a168cc1b))
* **projects:** preserve uncertain recovery and isolate chat startup events ([759d3f4](https://github.com/Sogni-AI/sogni-client/commit/759d3f45375a708d7fa59883b93a2b7d63ab2a54))

## [5.60.3](https://github.com/Sogni-AI/sogni-client/compare/v5.60.2...v5.60.3) (2026-10-03)


### Bug Fixes

* **projects:** allow additional server failure categories ([f4b92ed](https://github.com/Sogni-AI/sogni-client/commit/f4b92ed6fafdfb4c8c84be4a64792e100e050548))

## [5.60.2](https://github.com/Sogni-AI/sogni-client/compare/v5.60.1...v5.60.2) (2026-10-03)


### Bug Fixes

* **projects:** preserve server failure categories ([c5195ea](https://github.com/Sogni-AI/sogni-client/commit/c5195eaf5c8f1c2ebcbd7f953109150a1d616057))

## [5.60.1](https://github.com/Sogni-AI/sogni-client/compare/v5.60.0...v5.60.1) (2026-10-03)


### Bug Fixes

* **examples:** reuse one saved app ID per example instead of a new one per run ([c52fbab](https://github.com/Sogni-AI/sogni-client/commit/c52fbabc8e0e961d0e8c7c53d33b002cc17130d0))
* **examples:** wait for the SAM 3 mask over the socket instead of polling ([657fd85](https://github.com/Sogni-AI/sogni-client/commit/657fd85972d0a844027fe1b41ddd2f7b36bbf9fe))
* **socket:** reset the reconnect backoff only once the server authenticates ([ad642d3](https://github.com/Sogni-AI/sogni-client/commit/ad642d33d2847c6c62affa3ec17f5c444eff06bf))

# [5.60.0](https://github.com/Sogni-AI/sogni-client/compare/v5.59.0...v5.60.0) (2026-10-02)


### Bug Fixes

* **chat:** send a model-less music track over 300 s to ACE-Step ([f331df4](https://github.com/Sogni-AI/sogni-client/commit/f331df4b3e2b237e3b26aa001801c5fe2b2173e6))


### Features

* **chat:** make MiniMax Music 3 the default music model ([b600679](https://github.com/Sogni-AI/sogni-client/commit/b600679d18e18e40d236126e15f7282bae1d7171))

# [5.59.0](https://github.com/Sogni-AI/sogni-client/compare/v5.58.2...v5.59.0) (2026-10-02)


### Features

* **projects:** let ControlNet make its control map from a photo ([962bce3](https://github.com/Sogni-AI/sogni-client/commit/962bce367a5a31dd984f201ed049cea35f47b7b0))

## [5.58.2](https://github.com/Sogni-AI/sogni-client/compare/v5.58.1...v5.58.2) (2026-09-30)


### Bug Fixes

* **media:** trust Sogni's R2 and S3 Transfer Acceleration media links ([b32faf8](https://github.com/Sogni-AI/sogni-client/commit/b32faf8b43b5449ceffd7bbf8c45b20011393090))

## [5.58.1](https://github.com/Sogni-AI/sogni-client/compare/v5.58.0...v5.58.1) (2026-09-27)


### Bug Fixes

* **minimax-h3:** name keyframes as <Picture N> in the prompt guidance ([db85ad7](https://github.com/Sogni-AI/sogni-client/commit/db85ad709e6764c9b0b8fe3da60e18edccff69f2))

# [5.58.0](https://github.com/Sogni-AI/sogni-client/compare/v5.57.0...v5.58.0) (2026-09-27)


### Bug Fixes

* **test:** read the H3 example help from source in the keyframe check ([af210ad](https://github.com/Sogni-AI/sogni-client/commit/af210ade9443e731ae0663c1fb12236e6a36d513))


### Features

* **video:** add MiniMax H3 intermediate keyframes to i2v and flf2v ([17eaa1f](https://github.com/Sogni-AI/sogni-client/commit/17eaa1f40bccf395bd49dce3eed3b1d5bc7517e5))
* **video:** export calculateVideoFrames and sharpen MiniMax H3 keyframe errors ([33372d5](https://github.com/Sogni-AI/sogni-client/commit/33372d5859a07329b361f9ecaa0765e2e7107621))
* **video:** extend MiniMax H3 keyframes to Sound to Video and Ref2VA on their own slots ([72799d9](https://github.com/Sogni-AI/sogni-client/commit/72799d9d1601d9c820a7ec2d61a4cd583448237e))
* **video:** quote MiniMax H3 keyframes in estimateVideoCost ([58ab77d](https://github.com/Sogni-AI/sogni-client/commit/58ab77d90e7f6d925b86fbbdb3dfaa7f41793ac8))

# [5.57.0](https://github.com/Sogni-AI/sogni-client/compare/v5.56.3...v5.57.0) (2026-09-26)


### Features

* **projects:** fetch a project's results by id and list recent completed projects ([89cd46d](https://github.com/Sogni-AI/sogni-client/commit/89cd46d4991fcddc83737d2abc3a0106d3734660))

## [5.56.3](https://github.com/Sogni-AI/sogni-client/compare/v5.56.2...v5.56.3) (2026-09-26)


### Bug Fixes

* **projects:** know the live Wan sound-to-video and Qwen3 TTS ids as media ([f621acb](https://github.com/Sogni-AI/sogni-client/commit/f621acb974de81659a958b594f0a5c52c4d957e4))

## [5.56.2](https://github.com/Sogni-AI/sogni-client/compare/v5.56.1...v5.56.2) (2026-09-26)


### Bug Fixes

* **projects:** pick the result download endpoint from evidence, not an image default ([3f3dd42](https://github.com/Sogni-AI/sogni-client/commit/3f3dd42ead83f7f11772b27b1967dbd765db9860))
* **projects:** switch to the media endpoint once when the API says a result is media ([c80446f](https://github.com/Sogni-AI/sogni-client/commit/c80446f259c9dd13a1f0301f126f1f9009bd5876))

## [5.56.1](https://github.com/Sogni-AI/sogni-client/compare/v5.56.0...v5.56.1) (2026-09-25)


### Bug Fixes

* **enhance:** enhance with Krea 2 Turbo instead of FLUX.1 schnell ([1b3ffa9](https://github.com/Sogni-AI/sogni-client/commit/1b3ffa95a7a34c85137afec9c67a820d4c5e30f2))

# [5.56.0](https://github.com/Sogni-AI/sogni-client/compare/v5.55.0...v5.56.0) (2026-09-23)


### Features

* **video:** accept LoRAs on the MiniMax H3 audio-guide workflows ([2ad9987](https://github.com/Sogni-AI/sogni-client/commit/2ad9987c86e93494c364e058651f4e5133e91e55))

# [5.55.0](https://github.com/Sogni-AI/sogni-client/compare/v5.54.2...v5.55.0) (2026-09-23)


### Features

* **projects:** expose current queue explanations ([0794d91](https://github.com/Sogni-AI/sogni-client/commit/0794d912fea1a026f0c44f1d190aa4a94f81e4d1))

## [5.54.2](https://github.com/Sogni-AI/sogni-client/compare/v5.54.1...v5.54.2) (2026-09-23)


### Bug Fixes

* **auth:** isolate creation and recovery across account sessions ([a4b6387](https://github.com/Sogni-AI/sogni-client/commit/a4b63876f3e0fa5eaa7fb90c83accf4c30782b7c))
* **client:** preserve mixed-tab and pending request workflows ([449f8a4](https://github.com/Sogni-AI/sogni-client/commit/449f8a47af816b0a5ad16ba6fafa015bd686bbaa))
* **client:** preserve request ownership through connection changes ([5a16f9e](https://github.com/Sogni-AI/sogni-client/commit/5a16f9ec59cf891b48fc5638fb37bcd60142e79b))

## [5.54.1](https://github.com/Sogni-AI/sogni-client/compare/v5.54.0...v5.54.1) (2026-09-21)


### Bug Fixes

* **images:** preserve metadata opt-out and zero-valued controls ([b0195b6](https://github.com/Sogni-AI/sogni-client/commit/b0195b6fb16e493feba94b155efc74bdaa276076))

# [5.54.0](https://github.com/Sogni-AI/sogni-client/compare/v5.53.1...v5.54.0) (2026-09-20)


### Features

* **errors:** surface retryAfter and details on REST errors, and make reseed idempotent ([684f1bf](https://github.com/Sogni-AI/sogni-client/commit/684f1bf5baaa96ab0ef60ee8b3bc4c8c69644905))

## [5.53.1](https://github.com/Sogni-AI/sogni-client/compare/v5.53.0...v5.53.1) (2026-09-19)


### Bug Fixes

* **projects:** resend requests lost to a socket drop instead of failing them ([0d9fbee](https://github.com/Sogni-AI/sogni-client/commit/0d9fbee8b48aa3a73e18420d52691ac109806c4f))

# [5.53.0](https://github.com/Sogni-AI/sogni-client/compare/v5.52.1...v5.53.0) (2026-09-19)


### Features

* **projects:** return the daily fair-use share on cost estimates ([62594b1](https://github.com/Sogni-AI/sogni-client/commit/62594b1c67021015a69711081a2e668dee9514e7))

## [5.52.1](https://github.com/Sogni-AI/sogni-client/compare/v5.52.0...v5.52.1) (2026-09-18)


### Bug Fixes

* **browser:** preserve project submissions across socket reconnects ([#25](https://github.com/Sogni-AI/sogni-client/issues/25)) ([d65916e](https://github.com/Sogni-AI/sogni-client/commit/d65916e8a1ed38154c92d3237e2f4d937fa2c5da))

# [5.52.0](https://github.com/Sogni-AI/sogni-client/compare/v5.51.1...v5.52.0) (2026-09-18)


### Features

* **minimax-h3:** add the two-stage Reference to Video model selectors ([b9abcce](https://github.com/Sogni-AI/sogni-client/commit/b9abccede408f1cfcc30f4b26b9d686c32e50afc))

## [5.51.1](https://github.com/Sogni-AI/sogni-client/compare/v5.51.0...v5.51.1) (2026-09-16)


### Bug Fixes

* **chat:** send the accepted cost preview when confirming a chat run ([548fa9e](https://github.com/Sogni-AI/sogni-client/commit/548fa9e64b91e8d4c01bb7fe405bf0ea6d6a6e51))

# [5.51.0](https://github.com/Sogni-AI/sogni-client/compare/v5.50.1...v5.51.0) (2026-09-16)


### Features

* **projects:** expose personal LoRAs and hosted media tools ([201d0e0](https://github.com/Sogni-AI/sogni-client/commit/201d0e051b10a50d523094cfe169a204b9105452))

## [5.50.1](https://github.com/Sogni-AI/sogni-client/compare/v5.50.0...v5.50.1) (2026-09-15)


### Bug Fixes

* **projects:** recover terminal failures without full records ([6608600](https://github.com/Sogni-AI/sogni-client/commit/66086003414f27d3f2b874a230bf5e830e4c9f92))
* **projects:** settle known jobs during terminal recovery ([8f5cd0e](https://github.com/Sogni-AI/sogni-client/commit/8f5cd0e23627a20ca8fa9275daf0ccd3415ebc81))

# [5.50.0](https://github.com/Sogni-AI/sogni-client/compare/v5.49.1...v5.50.0) (2026-09-14)


### Features

* **hosted-tools:** pin protocol alpha.42 for the FastH3 audio-guide sound_to_video selectors ([6b4e6fe](https://github.com/Sogni-AI/sogni-client/commit/6b4e6fe61a5fe9f02158bf1a5fd857b644b28970))

## [5.49.1](https://github.com/Sogni-AI/sogni-client/compare/v5.49.0...v5.49.1) (2026-09-14)


### Bug Fixes

* **projects:** drop the retired 720p two-stage FastH3 ids ([7e9745a](https://github.com/Sogni-AI/sogni-client/commit/7e9745a077446bcd9fd4c4f7ef88505c9866e33e))

# [5.49.0](https://github.com/Sogni-AI/sogni-client/compare/v5.48.1...v5.49.0) (2026-09-14)


### Features

* **projects:** add MiniMax H3 FastH3 audio-guide video modes ([59872a3](https://github.com/Sogni-AI/sogni-client/commit/59872a3247d9d4ac825c62af97a9132ad4fa05ec))
* **projects:** add Pixal3D multi-view image-to-3D reconstruction ([5d34a25](https://github.com/Sogni-AI/sogni-client/commit/5d34a25f978dc04245f42cc4731312c2176b8d15))

## [5.48.1](https://github.com/Sogni-AI/sogni-client/compare/v5.48.0...v5.48.1) (2026-09-14)


### Bug Fixes

* **deps:** align the published protocol and tool snapshots ([d78b78f](https://github.com/Sogni-AI/sogni-client/commit/d78b78f624fa4375170a96a7f10f0d4274077d6d))

# [5.48.0](https://github.com/Sogni-AI/sogni-client/compare/v5.47.0...v5.48.0) (2026-09-14)


### Bug Fixes

* **rest:** surface a plain-text error body instead of the HTTP reason phrase ([2f76203](https://github.com/Sogni-AI/sogni-client/commit/2f762037bad19fd93af6d79d68dd9bc2fb002cf1))


### Features

* **projects:** recognize the MiniMax H3 FastH3 two-stage 720p model ids ([8fe8e22](https://github.com/Sogni-AI/sogni-client/commit/8fe8e228d9e8d1ce529947ab16aec4282bb2d96d))
* **video:** add seedance 2.5 export options ([bb10c17](https://github.com/Sogni-AI/sogni-client/commit/bb10c17872046e9bf46d6eda423e3d5f84e61180))

# [5.47.0](https://github.com/Sogni-AI/sogni-client/compare/v5.46.0...v5.47.0) (2026-09-13)


### Bug Fixes

* **projects:** finish upload fallback and submission cleanup ([9f9db15](https://github.com/Sogni-AI/sogni-client/commit/9f9db156ff7d338716c56008b909d8d20cb961d9))
* **projects:** refuse a retired outputScale instead of silently dropping it ([4b8e7b7](https://github.com/Sogni-AI/sogni-client/commit/4b8e7b730bdda7b51c440d750290a425d1a80f77))


### Features

* **chat:** route the MiniMax H3 FastH3 two-stage hosted selectors ([c7b87e5](https://github.com/Sogni-AI/sogni-client/commit/c7b87e5c6b83e83350bc263b023f4278d052e6f7))
* **projects:** integrate FastH3 two-stage SDK contracts ([36165ac](https://github.com/Sogni-AI/sogni-client/commit/36165acfe576cd3747f881ce1a7e35f140c9bac2))
* **projects:** move MiniMax H3 two-stage output to its own model ids ([2283184](https://github.com/Sogni-AI/sogni-client/commit/22831841e1cc51d639e0af5a6593e20bbac58f6d))

# [5.46.0](https://github.com/Sogni-AI/sogni-client/compare/v5.45.0...v5.46.0) (2026-09-12)


### Features

* **projects:** keep a render the server moves to another worker in its own job ([e3e49fc](https://github.com/Sogni-AI/sogni-client/commit/e3e49fc6e29b275227c6295bf6c8a75e0baa6e79)), closes [hi#water](https://github.com/hi/issues/water)

# [5.45.0](https://github.com/Sogni-AI/sogni-client/compare/v5.44.1...v5.45.0) (2026-09-12)


### Bug Fixes

* **deps:** bump sogni-protocol to 1.0.0-alpha.39 for the H3 2K option ([e4c58bd](https://github.com/Sogni-AI/sogni-client/commit/e4c58bd9edf8731aa565819488f4d6940b4b4240))


### Features

* **projects:** add outputScale for MiniMax H3 2K delivery ([fa0d9ef](https://github.com/Sogni-AI/sogni-client/commit/fa0d9ef9246ceefb023915d04ed119170388e900))

## [5.44.1](https://github.com/Sogni-AI/sogni-client/compare/v5.44.0...v5.44.1) (2026-09-11)


### Bug Fixes

* **examples:** support SAM boxes and validate prompt combinations ([d65db77](https://github.com/Sogni-AI/sogni-client/commit/d65db77decf00ca1d41d17a1608e0c12ec7ba8f7))
* **socket:** redact transport diagnostics before logging ([73ceee9](https://github.com/Sogni-AI/sogni-client/commit/73ceee9a7dbd48924bd17d62f2dc2458cd8c9190))

# [5.44.0](https://github.com/Sogni-AI/sogni-client/compare/v5.43.0...v5.44.0) (2026-09-11)


### Features

* **chat:** sync hosted FlashVSR options from protocol alpha.37 ([e94baea](https://github.com/Sogni-AI/sogni-client/commit/e94baea0d0a87559bf13f25373c8892ce050407f))

# [5.43.0](https://github.com/Sogni-AI/sogni-client/compare/v5.42.0...v5.43.0) (2026-09-11)


### Features

* **socket:** recover requests and chat streams across socket restarts ([248c618](https://github.com/Sogni-AI/sogni-client/commit/248c618c8d85d4ed74a1c82e65b1b98d2778c842))

# [5.42.0](https://github.com/Sogni-AI/sogni-client/compare/v5.41.0...v5.42.0) (2026-09-11)


### Features

* **projects:** reuse private subscriber uploads across projects ([938e8a4](https://github.com/Sogni-AI/sogni-client/commit/938e8a4d9716706530be4586ee324490f6374b01))

# [5.41.0](https://github.com/Sogni-AI/sogni-client/compare/v5.40.0...v5.41.0) (2026-09-11)


### Features

* **projects:** add GPT Image 2.5 Sunburst and Flare ([5fa58d0](https://github.com/Sogni-AI/sogni-client/commit/5fa58d0ab0bc49965f3d708532e3de146b33a670))

# [5.40.0](https://github.com/Sogni-AI/sogni-client/compare/v5.39.1...v5.40.0) (2026-09-11)


### Features

* **projects:** add FlashVSR detail, speed and seed options ([be8b5be](https://github.com/Sogni-AI/sogni-client/commit/be8b5be9025606c7f1f29e17fbe322942649c4f8))

## [5.39.1](https://github.com/Sogni-AI/sogni-client/compare/v5.39.0...v5.39.1) (2026-09-11)


### Bug Fixes

* **deps:** bump @sogni-ai/sogni-protocol to 1.0.0-alpha.35 ([103510e](https://github.com/Sogni-AI/sogni-client/commit/103510e3fe6769653c1b2e9d49d6ecfcbe7cb8e9))

# [5.39.0](https://github.com/Sogni-AI/sogni-client/compare/v5.38.0...v5.39.0) (2026-09-11)


### Bug Fixes

* **projects:** leave FlashVSR clip length to the server ([b589d2a](https://github.com/Sogni-AI/sogni-client/commit/b589d2a213c8654d45273fc54786ca25b5b7a860))


### Features

* **projects:** add getStatus live lookup and consult it before declaring a project lost ([484d797](https://github.com/Sogni-AI/sogni-client/commit/484d7976d372184e3823b1ee2711cab80f3a7a0a))

# [5.38.0](https://github.com/Sogni-AI/sogni-client/compare/v5.37.1...v5.38.0) (2026-09-11)


### Bug Fixes

* **deps:** lock @sogni-ai/sogni-protocol 1.0.0-alpha.34 from the registry ([9606173](https://github.com/Sogni-AI/sogni-client/commit/96061734ae210f49c9f4ad05ecaa85e0a023f42d))
* **rest:** omit unset query params instead of sending "undefined" ([270aa84](https://github.com/Sogni-AI/sogni-client/commit/270aa84ae960f999b5a12bc98dec936599c5a6be))


### Features

* **chat:** sync the hosted upscale_video tool from protocol alpha.34 ([7f232a9](https://github.com/Sogni-AI/sogni-client/commit/7f232a95e1c816cde0c8345657ef6c19d925a064))

## [5.37.1](https://github.com/Sogni-AI/sogni-client/compare/v5.37.0...v5.37.1) (2026-09-10)


### Bug Fixes

* **projects:** let FlashVSR adopt the verified source timing ([1333b95](https://github.com/Sogni-AI/sogni-client/commit/1333b958f82c17010848f8f384edb80d7e377e82))
* **workflows:** include upscale_image in hosted workflow tool names ([d0939a0](https://github.com/Sogni-AI/sogni-client/commit/d0939a02fa5fe602ebb572da898a152eae21e8ef))

# [5.37.0](https://github.com/Sogni-AI/sogni-client/compare/v5.36.3...v5.37.0) (2026-09-10)


### Features

* **projects:** add FlashVSR promptless video upscaling ([374fb6f](https://github.com/Sogni-AI/sogni-client/commit/374fb6f9efa9a9da08814b24a0c6c2037204538a))

## [5.36.3](https://github.com/Sogni-AI/sogni-client/compare/v5.36.2...v5.36.3) (2026-09-10)


### Bug Fixes

* **workflows:** serialize the content filter preference ([db0c187](https://github.com/Sogni-AI/sogni-client/commit/db0c187be57dc0a7bce0e54764c800c6e4391304))

## [5.36.2](https://github.com/Sogni-AI/sogni-client/compare/v5.36.1...v5.36.2) (2026-09-09)


### Bug Fixes

* **pixal3d:** retire prompted template variant ([1440621](https://github.com/Sogni-AI/sogni-client/commit/1440621d345b962ac3bee899578d4f8cd797a6af))
* **sam3:** accept an explicit multimask: false on the text path ([88eba94](https://github.com/Sogni-AI/sogni-client/commit/88eba9434eeb21a3a116b8ee4ec5533c41d08413))

## [5.36.1](https://github.com/Sogni-AI/sogni-client/compare/v5.36.0...v5.36.1) (2026-09-08)


### Bug Fixes

* **chat:** export Qwen speech tool helper ([cd1a37f](https://github.com/Sogni-AI/sogni-client/commit/cd1a37f9644967a015b394cbbed9947eec62a940))

# [5.36.0](https://github.com/Sogni-AI/sogni-client/compare/v5.35.0...v5.36.0) (2026-09-08)


### Bug Fixes

* **deps:** consume Qwen speech protocol ([40f7a44](https://github.com/Sogni-AI/sogni-client/commit/40f7a449f994dfee1a85992602d0453c5fca3fb4))


### Features

* **projects:** support speech generation and voice cloning ([d660c21](https://github.com/Sogni-AI/sogni-client/commit/d660c2133dcf7c423ea3c1f1f1eb22ec6280b097))

# [5.35.0](https://github.com/Sogni-AI/sogni-client/compare/v5.34.1...v5.35.0) (2026-09-08)


### Features

* **projects:** let a caller pick the Pixal3D reconstruction graph ([60a4926](https://github.com/Sogni-AI/sogni-client/commit/60a49260cdb3816dc0bb2cce934f2756a4065d3f))
* **projects:** port the BiRefNet background-removal surface ([2c6b8d8](https://github.com/Sogni-AI/sogni-client/commit/2c6b8d8334afa512e5d1a16ad51b627647b8b2dc))

## [5.34.1](https://github.com/Sogni-AI/sogni-client/compare/v5.34.0...v5.34.1) (2026-09-08)


### Bug Fixes

* **projects:** mint REST-discovered result URLs and refuse mask enhancement ([07a0ab8](https://github.com/Sogni-AI/sogni-client/commit/07a0ab8999abc9f908ddaf0915d61790f050cfbb))

# [5.34.0](https://github.com/Sogni-AI/sogni-client/compare/v5.33.0...v5.34.0) (2026-09-08)


### Bug Fixes

* **projects:** accept the SAM 3 applyMask and maxInstances fields ([619348c](https://github.com/Sogni-AI/sogni-client/commit/619348cfdd6a09d86b301067b83c52e0dab9779a))


### Features

* **projects:** export the 3D and segmentation capability surface ([27a7d68](https://github.com/Sogni-AI/sogni-client/commit/27a7d68be9beaa7176f8227e9d1eeae0bcf5e549))

# [5.33.0](https://github.com/Sogni-AI/sogni-client/compare/v5.32.0...v5.33.0) (2026-09-08)


### Features

* **sam3,pixal3d:** expose the new segmentation and 3D options ([1e099a3](https://github.com/Sogni-AI/sogni-client/commit/1e099a31b94d7657a8e9904ea2203b69a89447c6))

# [5.32.0](https://github.com/Sogni-AI/sogni-client/compare/v5.31.0...v5.32.0) (2026-09-07)


### Bug Fixes

* **projects:** update the Wan 3 checks to the smartDuration retirement ([9c22d49](https://github.com/Sogni-AI/sogni-client/commit/9c22d49324bd9bb601a810a6897856009755ca2b))


### Features

* **projects:** deliver Pixal3D 3D model artifacts ([8240830](https://github.com/Sogni-AI/sogni-client/commit/82408308520481336289b054718daa28f3073be5))

# [5.31.0](https://github.com/Sogni-AI/sogni-client/compare/v5.30.0...v5.31.0) (2026-09-06)


### Features

* **projects:** use canonical SAM3 model id ([3fbeab3](https://github.com/Sogni-AI/sogni-client/commit/3fbeab378021fcaefaea93981889bd34c4327fe9))

# [5.30.0](https://github.com/Sogni-AI/sogni-client/compare/v5.29.2...v5.30.0) (2026-09-06)


### Features

* **projects:** support attested world generation ([99ab932](https://github.com/Sogni-AI/sogni-client/commit/99ab932e26d320de6f5423e657f0ea034c19bfbe))

## [5.29.2](https://github.com/Sogni-AI/sogni-client/compare/v5.29.1...v5.29.2) (2026-09-05)


### Bug Fixes

* **client:** support REST-only startup without app ID ([90dc94d](https://github.com/Sogni-AI/sogni-client/commit/90dc94d8ca2fa5ca7a3e05aa58efc2543979794d))

## [5.29.1](https://github.com/Sogni-AI/sogni-client/compare/v5.29.0...v5.29.1) (2026-09-05)


### Bug Fixes

* **projects:** settle canceled and recovered terminal projects ([4f687eb](https://github.com/Sogni-AI/sogni-client/commit/4f687eb1d7da00f935adb17793d773318e53d080))

# [5.29.0](https://github.com/Sogni-AI/sogni-client/compare/v5.28.0...v5.29.0) (2026-09-05)


### Features

* **projects:** type the model unload and load phases a worker reports while initiating ([3e8d04d](https://github.com/Sogni-AI/sogni-client/commit/3e8d04d25bf50809f36ab9b81229d54e691cd102))

# [5.28.0](https://github.com/Sogni-AI/sogni-client/compare/v5.27.1...v5.28.0) (2026-09-04)


### Features

* **announcements:** add the appAlert event and announcements API ([abcc1f4](https://github.com/Sogni-AI/sogni-client/commit/abcc1f4de5a384bbfffe6de0ec7b922ed59df43d))

## [5.27.1](https://github.com/Sogni-AI/sogni-client/compare/v5.27.0...v5.27.1) (2026-09-02)


### Bug Fixes

* **projects:** keep isNSFW meaning withheld so upgrading changes nothing ([0e4416f](https://github.com/Sogni-AI/sogni-client/commit/0e4416f6fa0eb290454f6401a51b8cb3cd291626))

# [5.27.0](https://github.com/Sogni-AI/sogni-client/compare/v5.26.4...v5.27.0) (2026-09-02)


### Features

* **projects:** deliver labelled sensitive media instead of withholding it ([d4dc156](https://github.com/Sogni-AI/sogni-client/commit/d4dc156248938e606118a50b4095d504642ca5e9))

## [5.26.4](https://github.com/Sogni-AI/sogni-client/compare/v5.26.3...v5.26.4) (2026-09-02)


### Bug Fixes

* **deps:** bump @sogni-ai/sogni-protocol to 1.0.0-alpha.32 ([a9b6353](https://github.com/Sogni-AI/sogni-client/commit/a9b635393cd9cbf879ec947e24a56f44940f2dfd))

## [5.26.3](https://github.com/Sogni-AI/sogni-client/compare/v5.26.2...v5.26.3) (2026-09-02)


### Bug Fixes

* **minimax-h3:** expose FastH3 hosted selectors ([67d3870](https://github.com/Sogni-AI/sogni-client/commit/67d38708b485045f906b6b43dfa2c5e37835e94e))

## [5.26.2](https://github.com/Sogni-AI/sogni-client/compare/v5.26.1...v5.26.2) (2026-09-01)


### Bug Fixes

* **minimax-h3:** classify FastH3 as video ([9363db8](https://github.com/Sogni-AI/sogni-client/commit/9363db80de674a8a84701165b061bc7cc436e158))

## [5.26.1](https://github.com/Sogni-AI/sogni-client/compare/v5.26.0...v5.26.1) (2026-08-30)


### Bug Fixes

* **video:** reject the retired Wan 3 smartDuration parameter ([c8259d6](https://github.com/Sogni-AI/sogni-client/commit/c8259d6730b893f9e8f478229249db0a380bd9dc))

# [5.26.0](https://github.com/Sogni-AI/sogni-client/compare/v5.25.0...v5.26.0) (2026-08-29)


### Features

* **projects:** list in-flight projects on other app instances ([4358b8c](https://github.com/Sogni-AI/sogni-client/commit/4358b8c92869b24d51a53cbd60aa0f3e2ee5329e))

# [5.25.0](https://github.com/Sogni-AI/sogni-client/compare/v5.24.1...v5.25.0) (2026-08-29)


### Bug Fixes

* **examples:** align H3 accelerator checks ([40d44df](https://github.com/Sogni-AI/sogni-client/commit/40d44df11390f0ce1379782eca913227521e46ff))
* **video:** align enhanced Wan3 controls ([a31bf0e](https://github.com/Sogni-AI/sogni-client/commit/a31bf0e0e3fbf3a521a984ff827a05fe7263128c))


### Features

* **projects:** resume in-flight projects across reconnects and refreshes ([c33acee](https://github.com/Sogni-AI/sogni-client/commit/c33acee778ff39e96d6bdad4409511e2ae173907))
* **video:** add Wan 3 Enhanced routing ([9b8b822](https://github.com/Sogni-AI/sogni-client/commit/9b8b82296d85577eec0eac92c7aef8edb9e33bae))
* **video:** support Wan 3 Enhanced ([6f3da32](https://github.com/Sogni-AI/sogni-client/commit/6f3da32efbc0d784c7e88c64f874c830f921d747))

## [5.24.1](https://github.com/Sogni-AI/sogni-client/compare/v5.24.0...v5.24.1) (2026-08-29)


### Bug Fixes

* **workflows:** expose explicit workflow waiting-state fields ([ef43028](https://github.com/Sogni-AI/sogni-client/commit/ef430287b95dcda04662c7d6fe5e8fb85c6a2905))

# [5.24.0](https://github.com/Sogni-AI/sogni-client/compare/v5.23.0...v5.24.0) (2026-08-29)


### Features

* **projects:** resume in-flight projects across reconnects and refreshes ([58666ef](https://github.com/Sogni-AI/sogni-client/commit/58666ef2336c9edc269358b59acfcfb1e015aaae))

# [5.23.0](https://github.com/Sogni-AI/sogni-client/compare/v5.22.0...v5.23.0) (2026-08-28)


### Features

* **estimate:** add live-benchmarked time estimate to cost quotes ([3b4dad4](https://github.com/Sogni-AI/sogni-client/commit/3b4dad42d62227bbbd176c94963d45412006ba72))

# [5.22.0](https://github.com/Sogni-AI/sogni-client/compare/v5.21.4...v5.22.0) (2026-08-28)


### Features

* **video:** add MiniMax H3 Balanced tier ([14a77d3](https://github.com/Sogni-AI/sogni-client/commit/14a77d32aba4d7da005a8cb6ed5430b03a7a5e35))

## [5.21.4](https://github.com/Sogni-AI/sogni-client/compare/v5.21.3...v5.21.4) (2026-08-27)


### Bug Fixes

* **video:** make H3 duration hints optional ([e2d1870](https://github.com/Sogni-AI/sogni-client/commit/e2d1870a4c663069a935d4b0204d15ef69f9d179))

## [5.21.3](https://github.com/Sogni-AI/sogni-client/compare/v5.21.2...v5.21.3) (2026-08-26)


### Bug Fixes

* **video:** restore Wan 3 prompt expansion ([36a839f](https://github.com/Sogni-AI/sogni-client/commit/36a839f41cf8562fa3ee9bc2d07eb4cfd88dcde4))

## [5.21.2](https://github.com/Sogni-AI/sogni-client/compare/v5.21.1...v5.21.2) (2026-08-26)


### Bug Fixes

* **video:** keep Wan 3 references generative ([380e75f](https://github.com/Sogni-AI/sogni-client/commit/380e75f9b777ca3159904e92ce7c146103971c3e))

## [5.21.1](https://github.com/Sogni-AI/sogni-client/compare/v5.21.0...v5.21.1) (2026-08-26)


### Bug Fixes

* **deps:** consume corrected Wan 3 protocol ([ea1b8d8](https://github.com/Sogni-AI/sogni-client/commit/ea1b8d8fed1766f8a29f7fb0b0bd696d974056b5))
* **video:** allow Wan 3 fixed-ratio extensions ([157fc90](https://github.com/Sogni-AI/sogni-client/commit/157fc908d2bb892b4bc41ac7e0e283c1438802ce))
* **video:** keep Wan 3 prompt shaping client-side ([4ed1e51](https://github.com/Sogni-AI/sogni-client/commit/4ed1e51bd4556f7210ce18bc2d3d10305256193c))

# [5.21.0](https://github.com/Sogni-AI/sogni-client/compare/v5.20.0...v5.21.0) (2026-08-26)


### Features

* **video:** quote H3 reference input ([e720d54](https://github.com/Sogni-AI/sogni-client/commit/e720d540d693b21e97d07960f4a258ffa3872ca7))

# [5.20.0](https://github.com/Sogni-AI/sogni-client/compare/v5.19.5...v5.20.0) (2026-08-25)


### Bug Fixes

* **deps:** consume Wan3 protocol ([33ad38b](https://github.com/Sogni-AI/sogni-client/commit/33ad38b428bf34d144c2686e4ecac18533a62b49))
* **video:** harden Wan3 transport ([c38606b](https://github.com/Sogni-AI/sogni-client/commit/c38606bc0df3d4febd09e8f5b6f9d0141a132ef6))


### Features

* **video:** integrate Alibaba Wan 3 ([30dc496](https://github.com/Sogni-AI/sogni-client/commit/30dc496a2fdcb9529b8694b60161bd4e62b27232))
* **video:** merge Wan3 integration ([1545413](https://github.com/Sogni-AI/sogni-client/commit/154541329bb6ec773f4f0fcc191a24fd26cbd2cc))

## [5.19.5](https://github.com/Sogni-AI/sogni-client/compare/v5.19.4...v5.19.5) (2026-08-25)


### Bug Fixes

* **release:** commit lockfile version updates ([3cb78c4](https://github.com/Sogni-AI/sogni-client/commit/3cb78c4b30f24cbc8da3884cab11bc812804d8b0))

## [5.19.4](https://github.com/Sogni-AI/sogni-client/compare/v5.19.3...v5.19.4) (2026-08-25)


### Bug Fixes

* **projects:** harden confirmed cancellation ([b508820](https://github.com/Sogni-AI/sogni-client/commit/b508820b4f9c8476dcf0db96963668a0ff133d97))

## [5.19.3](https://github.com/Sogni-AI/sogni-client/compare/v5.19.2...v5.19.3) (2026-08-25)


### Bug Fixes

* **projects:** require confirmed cancellation ([9368155](https://github.com/Sogni-AI/sogni-client/commit/9368155676d4a1ed0bddba1893be9bcede463e1b))

## [5.19.2](https://github.com/Sogni-AI/sogni-client/compare/v5.19.1...v5.19.2) (2026-08-25)


### Bug Fixes

* **models:** require exact media capability identities ([7861b80](https://github.com/Sogni-AI/sogni-client/commit/7861b80e480ed25082a6cf2a85c02de5e026efb0))

## [5.19.1](https://github.com/Sogni-AI/sogni-client/compare/v5.19.0...v5.19.1) (2026-08-25)


### Bug Fixes

* **deps:** update sogni-protocol to 1.0.0-alpha.26 ([ee2b5cd](https://github.com/Sogni-AI/sogni-client/commit/ee2b5cdb4f81018c1edc9be28e7a80d6eb44e515))

# [5.19.0](https://github.com/Sogni-AI/sogni-client/compare/v5.18.3...v5.19.0) (2026-08-25)


### Features

* **projects:** support explicit Seedance 2.5 task routing ([bee2cae](https://github.com/Sogni-AI/sogni-client/commit/bee2cae6e13d92280700929272dc32a2da98be11))

## [5.18.3](https://github.com/Sogni-AI/sogni-client/compare/v5.18.2...v5.18.3) (2026-08-25)


### Bug Fixes

* **deps:** adopt protocol alpha.25 video contracts ([c998413](https://github.com/Sogni-AI/sogni-client/commit/c99841339d6448b36e1306c018980331d3799702))

## [5.18.2](https://github.com/Sogni-AI/sogni-client/compare/v5.18.1...v5.18.2) (2026-08-24)


### Bug Fixes

* **deps:** bump @sogni-ai/sogni-protocol to 1.0.0-alpha.24 ([77f6ec1](https://github.com/Sogni-AI/sogni-client/commit/77f6ec11539a41f178b5c3dbd2bd96d79f567166))

## [5.18.1](https://github.com/Sogni-AI/sogni-client/compare/v5.18.0...v5.18.1) (2026-08-24)


### Bug Fixes

* **projects:** forward video reference image counts ([b85fee7](https://github.com/Sogni-AI/sogni-client/commit/b85fee752a29eae358ce7c542ef2fe05f88c4ed5))
* **projects:** size the job runtime limit by network and media type ([abcb3eb](https://github.com/Sogni-AI/sogni-client/commit/abcb3eb3f77fe779a30433d975b94e9508ab7861))

# [5.18.0](https://github.com/Sogni-AI/sogni-client/compare/v5.17.0...v5.18.0) (2026-08-24)


### Bug Fixes

* **socket:** keep an error handler attached while closing the socket ([2aa35bb](https://github.com/Sogni-AI/sogni-client/commit/2aa35bb861089fdcc83922d53ebe7a03e1db8fd9))


### Features

* **chat:** retire the seedance2-fast selector in favor of Seedance 2.0 Mini ([9ea3c13](https://github.com/Sogni-AI/sogni-client/commit/9ea3c1301573b725978e0e1cfe3352fcc2403af5))

# [5.17.0](https://github.com/Sogni-AI/sogni-client/compare/v5.16.0...v5.17.0) (2026-08-19)


### Features

* **projects:** add the LoRA catalog to the Projects API ([56d0616](https://github.com/Sogni-AI/sogni-client/commit/56d0616121edad23d35ad75c07c2606a3635cb36))

# [5.16.0](https://github.com/Sogni-AI/sogni-client/compare/v5.15.5...v5.16.0) (2026-08-17)


### Features

* **account:** expose free Spark availability and reward claim reason ([2094ea3](https://github.com/Sogni-AI/sogni-client/commit/2094ea30eb4a837fc274ef1d221b0c9768a353b3))

## [5.15.5](https://github.com/Sogni-AI/sogni-client/compare/v5.15.4...v5.15.5) (2026-08-17)


### Bug Fixes

* **account:** clarify server-managed trial checkout ([53f1a3a](https://github.com/Sogni-AI/sogni-client/commit/53f1a3ad675a0196582f7c486a10d51d1d355d24))
* **deps:** bump sogni protocol to 1.0.0-alpha.22 ([f708a14](https://github.com/Sogni-AI/sogni-client/commit/f708a147ae619f95858b847c8c7651cc6a5e2a8d))

## [5.15.4](https://github.com/Sogni-AI/sogni-client/compare/v5.15.3...v5.15.4) (2026-08-16)


### Bug Fixes

* **projects:** allow RTX VSR 16K dimensions ([45208c3](https://github.com/Sogni-AI/sogni-client/commit/45208c3742b3fd6be2293ab2669fedbff1f37aee))

## [5.15.3](https://github.com/Sogni-AI/sogni-client/compare/v5.15.2...v5.15.3) (2026-08-15)


### Bug Fixes

* **models:** tolerate legacy image tiers without guidance ([bccf85f](https://github.com/Sogni-AI/sogni-client/commit/bccf85f22c9b39e6186960a5b06e7bc0cb7c5727))

## [5.15.2](https://github.com/Sogni-AI/sogni-client/compare/v5.15.1...v5.15.2) (2026-08-15)


### Bug Fixes

* **projects:** allow sparse audio model tiers ([1410426](https://github.com/Sogni-AI/sogni-client/commit/1410426dedc6fe182020e242040bf2eac956f739))

## [5.15.1](https://github.com/Sogni-AI/sogni-client/compare/v5.15.0...v5.15.1) (2026-08-15)


### Bug Fixes

* **projects:** allow Comfy image tiers without guidance ([0b1374e](https://github.com/Sogni-AI/sogni-client/commit/0b1374ecc515ed14dc7f546d7e7ea48cd7a543e7))

# [5.15.0](https://github.com/Sogni-AI/sogni-client/compare/v5.14.0...v5.15.0) (2026-08-15)


### Features

* **models:** expose video geometry constraints ([7bda4ff](https://github.com/Sogni-AI/sogni-client/commit/7bda4ff88120140c7368f0b29a5abbcfae3247f9))

# [5.14.0](https://github.com/Sogni-AI/sogni-client/compare/v5.13.0...v5.14.0) (2026-08-15)


### Features

* **chat:** add RTX VSR model routing ([a317a00](https://github.com/Sogni-AI/sogni-client/commit/a317a0046bf5f2689f1367e4589f0cc7807a3859))

# [5.13.0](https://github.com/Sogni-AI/sogni-client/compare/v5.12.1...v5.13.0) (2026-08-14)


### Bug Fixes

* **models:** align image catalog with current protocol ([52ce945](https://github.com/Sogni-AI/sogni-client/commit/52ce9454391a8f6d010dd6475a389bbd5ba338e0))


### Features

* **account:** expose actionable subscription limit state ([00d1292](https://github.com/Sogni-AI/sogni-client/commit/00d129275cb1e7d8c3b7de3d55df96d12a09ad0b))

## [5.12.1](https://github.com/Sogni-AI/sogni-client/compare/v5.12.0...v5.12.1) (2026-08-14)


### Bug Fixes

* **deps:** align protocol alpha.20 ([74205c8](https://github.com/Sogni-AI/sogni-client/commit/74205c8bcc9f5ed84ce72b13c5dc536a227b3cd0))

# [5.12.0](https://github.com/Sogni-AI/sogni-client/compare/v5.11.0...v5.12.0) (2026-08-14)


### Bug Fixes

* **chat:** align Music 3 hosted schema parity ([df41b8e](https://github.com/Sogni-AI/sogni-client/commit/df41b8e04c4a65fe9df93e49ee8f055e0a84bd30))


### Features

* **video:** support MiniMax H3 R2V Turbo ([453713f](https://github.com/Sogni-AI/sogni-client/commit/453713f860c9da4249b9de8ec62f78d9d2c105cd))

# [5.11.0](https://github.com/Sogni-AI/sogni-client/compare/v5.10.0...v5.11.0) (2026-08-14)


### Bug Fixes

* **music:** correct Music 3 cost framing to ~20x ACE Turbo ([e3eeb8d](https://github.com/Sogni-AI/sogni-client/commit/e3eeb8df4941d44eb45414655e90f6c3742b8b35))


### Features

* **audio:** register minimax_music3 across SDK gates ([27dc68d](https://github.com/Sogni-AI/sogni-client/commit/27dc68ddbb99621ad1dbd58d3ed6aeef068db999))

# [5.10.0](https://github.com/Sogni-AI/sogni-client/compare/v5.9.0...v5.10.0) (2026-08-13)


### Features

* **video:** support H3 last-frame-only input ([51ffc77](https://github.com/Sogni-AI/sogni-client/commit/51ffc775f76a3fbb1b8da6497c6ba4e8d84d0289))

# [5.9.0](https://github.com/Sogni-AI/sogni-client/compare/v5.8.0...v5.9.0) (2026-08-13)


### Features

* **video:** add LTX 2.5 SDK support ([459695f](https://github.com/Sogni-AI/sogni-client/commit/459695fe0707538e1582d1745e6c753f87c0ee8d))

# [5.8.0](https://github.com/Sogni-AI/sogni-client/compare/v5.7.1...v5.8.0) (2026-08-08)


### Features

* **projects:** surface worker ETA confidence interval on progress events ([d46076f](https://github.com/Sogni-AI/sogni-client/commit/d46076f0f3aada39c13d078b4e32134efadc83a0))

## [5.7.1](https://github.com/Sogni-AI/sogni-client/compare/v5.7.0...v5.7.1) (2026-08-08)


### Bug Fixes

* **deps:** bump sogni protocol to alpha.18 ([aa9404f](https://github.com/Sogni-AI/sogni-client/commit/aa9404fe5f589a9c27a924b843000b989ca07a45))

# [5.7.0](https://github.com/Sogni-AI/sogni-client/compare/v5.6.0...v5.7.0) (2026-08-08)


### Features

* **projects:** expose queue start estimates ([e390db8](https://github.com/Sogni-AI/sogni-client/commit/e390db89ca344e5a3b2c8b12d0773cd8f005b184))

# [5.6.0](https://github.com/Sogni-AI/sogni-client/compare/v5.5.1...v5.6.0) (2026-08-08)


### Features

* **video:** complete H3 and Seedance request routing ([9e9429e](https://github.com/Sogni-AI/sogni-client/commit/9e9429eda1fefec96193c3d57344f566f26424f7))

## [5.5.1](https://github.com/Sogni-AI/sogni-client/compare/v5.5.0...v5.5.1) (2026-08-08)


### Bug Fixes

* **deps:** bump sogni protocol to alpha.17 ([1559c30](https://github.com/Sogni-AI/sogni-client/commit/1559c3096ef98ff6c73ddb1f2c4f93718ec7bd9a))

# [5.5.0](https://github.com/Sogni-AI/sogni-client/compare/v5.4.0...v5.5.0) (2026-08-06)


### Features

* **docs:** guide image-edit model choice by intent ([d8903cd](https://github.com/Sogni-AI/sogni-client/commit/d8903cd23644847f27258aedee603c7a02e8fa3f))

# [5.4.0](https://github.com/Sogni-AI/sogni-client/compare/v5.3.3...v5.4.0) (2026-08-04)


### Bug Fixes

* **chat:** reject minimax-h3-r2v direct tool execution loudly ([d830290](https://github.com/Sogni-AI/sogni-client/commit/d83029021035ab58ff2b6d03531ab051c97b31b9))
* **deps:** bump sogni-protocol to 1.0.0-alpha.13 ([a8374e6](https://github.com/Sogni-AI/sogni-client/commit/a8374e6eca59e4224e1ce959166399a9d260bd65))
* **deps:** consume MiniMax H3 reference contract ([19cde2e](https://github.com/Sogni-AI/sogni-client/commit/19cde2eb3ec2e743a188f6dc5dc252a99afe8294))
* **docs:** normalize release metadata ([419fd20](https://github.com/Sogni-AI/sogni-client/commit/419fd2036b962c0e24b6b051dee62d4f52cb9600))
* **projects:** forbid referenceImageEnd on MiniMax H3 i2v uploads ([f1c1018](https://github.com/Sogni-AI/sogni-client/commit/f1c10181c3efbb363f1c353fc1016bb817e23ae6))
* **projects:** resolve project liveness from the socket, not a 404 ([561dab4](https://github.com/Sogni-AI/sogni-client/commit/561dab4527253e5e84b3a2a6b2d64874fba1a088))
* **projects:** separate queue and job runtime timeouts ([dee3d20](https://github.com/Sogni-AI/sogni-client/commit/dee3d209345958046435b81f288324ae71e741a2))
* **projects:** stop cancelling healthy queued projects on 404 sync ([5e4232f](https://github.com/Sogni-AI/sogni-client/commit/5e4232f134e9389ad7c8e1eb54c6223a55e58e8a))
* **release:** refresh alpha security package ([6187728](https://github.com/Sogni-AI/sogni-client/commit/61877280fd977f28de408ec84a8c2e2d5f5317d0))


### Features

* **release:** promote current alpha capabilities to main ([5d482e2](https://github.com/Sogni-AI/sogni-client/commit/5d482e2b2b4abd0a1cdd2c7605a8b59f533af446))
* **video:** add MiniMax H3 generation workflows ([662b9ff](https://github.com/Sogni-AI/sogni-client/commit/662b9ffd5c6cda707ad8f506f41e595e87556845))
* **video:** add MiniMax H3 reference uploads ([7f19550](https://github.com/Sogni-AI/sogni-client/commit/7f195504389ebcb944ac0de08e2e13a431598508))

# [5.4.0-alpha.6](https://github.com/Sogni-AI/sogni-client/compare/v5.4.0-alpha.5...v5.4.0-alpha.6) (2026-08-04)


### Bug Fixes

* **deps:** bump sogni-protocol to 1.0.0-alpha.13 ([a8374e6](https://github.com/Sogni-AI/sogni-client/commit/a8374e6eca59e4224e1ce959166399a9d260bd65))

# [5.4.0-alpha.5](https://github.com/Sogni-AI/sogni-client/compare/v5.4.0-alpha.4...v5.4.0-alpha.5) (2026-08-04)


### Bug Fixes

* **projects:** separate queue and job runtime timeouts ([dee3d20](https://github.com/Sogni-AI/sogni-client/commit/dee3d209345958046435b81f288324ae71e741a2))

# [5.4.0-alpha.4](https://github.com/Sogni-AI/sogni-client/compare/v5.4.0-alpha.3...v5.4.0-alpha.4) (2026-08-04)


### Bug Fixes

* **projects:** resolve project liveness from the socket, not a 404 ([561dab4](https://github.com/Sogni-AI/sogni-client/commit/561dab4527253e5e84b3a2a6b2d64874fba1a088))

# [5.4.0-alpha.3](https://github.com/Sogni-AI/sogni-client/compare/v5.4.0-alpha.2...v5.4.0-alpha.3) (2026-08-04)


### Bug Fixes

* **chat:** reject minimax-h3-r2v direct tool execution loudly ([d830290](https://github.com/Sogni-AI/sogni-client/commit/d83029021035ab58ff2b6d03531ab051c97b31b9))
* **projects:** forbid referenceImageEnd on MiniMax H3 i2v uploads ([f1c1018](https://github.com/Sogni-AI/sogni-client/commit/f1c10181c3efbb363f1c353fc1016bb817e23ae6))
* **projects:** stop cancelling healthy queued projects on 404 sync ([5e4232f](https://github.com/Sogni-AI/sogni-client/commit/5e4232f134e9389ad7c8e1eb54c6223a55e58e8a))

# [5.4.0-alpha.2](https://github.com/Sogni-AI/sogni-client/compare/v5.4.0-alpha.1...v5.4.0-alpha.2) (2026-08-04)


### Bug Fixes

* **deps:** consume MiniMax H3 reference contract ([19cde2e](https://github.com/Sogni-AI/sogni-client/commit/19cde2eb3ec2e743a188f6dc5dc252a99afe8294))


### Features

* **video:** add MiniMax H3 reference uploads ([7f19550](https://github.com/Sogni-AI/sogni-client/commit/7f195504389ebcb944ac0de08e2e13a431598508))

# [5.4.0-alpha.1](https://github.com/Sogni-AI/sogni-client/compare/v5.3.3-alpha.2...v5.4.0-alpha.1) (2026-08-04)


### Features

* **video:** add MiniMax H3 generation workflows ([662b9ff](https://github.com/Sogni-AI/sogni-client/commit/662b9ffd5c6cda707ad8f506f41e595e87556845))

## [5.3.3](https://github.com/Sogni-AI/sogni-client/compare/v5.3.2...v5.3.3) (2026-08-02)


### Bug Fixes

* **docs:** normalize release metadata ([40a1f4d](https://github.com/Sogni-AI/sogni-client/commit/40a1f4d0a1444c1e767ff81a1489123d3af58189))

## [5.3.3-alpha.2](https://github.com/Sogni-AI/sogni-client/compare/v5.3.3-alpha.1...v5.3.3-alpha.2) (2026-08-02)


### Bug Fixes

* **docs:** normalize release metadata ([419fd20](https://github.com/Sogni-AI/sogni-client/commit/419fd2036b962c0e24b6b051dee62d4f52cb9600))

## [5.3.1](https://github.com/Sogni-AI/sogni-client/compare/v5.3.0...v5.3.1) (2026-07-30)


### Bug Fixes

* **deps:** bump protocol package to alpha.10 ([dfe635e](https://github.com/Sogni-AI/sogni-client/commit/dfe635eb1d2c02db3caa4beae035d3917449b847))

# [5.3.0](https://github.com/Sogni-AI/sogni-client/compare/v5.2.0...v5.3.0) (2026-07-30)


### Features

* **telemetry:** add agent attribution contract ([8da7c28](https://github.com/Sogni-AI/sogni-client/commit/8da7c2884afa8b79396f83381cb282284c5fc616))
* **telemetry:** add agent attribution contract ([#19](https://github.com/Sogni-AI/sogni-client/issues/19)) ([287a5d8](https://github.com/Sogni-AI/sogni-client/commit/287a5d82b71d27e2699aae4a075c7608c993edf8))

# [5.2.0](https://github.com/Sogni-AI/sogni-client/compare/v5.1.0...v5.2.0) (2026-07-29)


### Bug Fixes

* enforce Krea identity edit bounds ([bb4ddab](https://github.com/Sogni-AI/sogni-client/commit/bb4ddab6c649214eb9e329944c6ee49431e1feff))


### Features

* add chat safe-content routing flag ([822a863](https://github.com/Sogni-AI/sogni-client/commit/822a863c7a6888defd67ce79b63751bc92c23b7c))
* add Krea identity edit awareness ([bcb7cc3](https://github.com/Sogni-AI/sogni-client/commit/bcb7cc3068f30233ded5f1f546ed9604c2d98743))
* **chat:** add direct hosted tool execution ([d5c182a](https://github.com/Sogni-AI/sogni-client/commit/d5c182a14d31a8fdb661c67682fa6cc2401188d3))
* **examples:** add opt-in 10Eros model ([9ec210d](https://github.com/Sogni-AI/sogni-client/commit/9ec210dce2638375220a05cc2491e6e31c11603d))
* expose image vae options ([1384c4e](https://github.com/Sogni-AI/sogni-client/commit/1384c4e372de2e8e50e4256946fb5dbe5ddae0e8))
* **projects:** expose LoRA preparation progress ([3a0b3c3](https://github.com/Sogni-AI/sogni-client/commit/3a0b3c30c627a17f1c51877e72f01ea1d67e718b))
* **release:** promote latest alpha SDK updates ([d2542f3](https://github.com/Sogni-AI/sogni-client/commit/d2542f3a14f4c8f494c228f3c0da15d45987b0cc))

# [5.1.0](https://github.com/Sogni-AI/sogni-client/compare/v5.0.0...v5.1.0) (2026-07-10)


### Bug Fixes

* **account:** correct trial usage SDK surface and eligibility reason docs ([222252d](https://github.com/Sogni-AI/sogni-client/commit/222252d87305f72b0be71f23b26a6607ad25bf46))
* **account:** map real socket entitlement status domain without dropping fields ([c2e7499](https://github.com/Sogni-AI/sogni-client/commit/c2e7499c5d254e8ce61da257b44307bca97ea56c))
* **deps:** bump @sogni-ai/sogni-protocol to 1.0.0-alpha.9 ([05008b9](https://github.com/Sogni-AI/sogni-client/commit/05008b9fc62f326f52c72d43a1b71e8b9cd3f1f3))
* **deps:** bump sogni protocol alpha ([e2f9a4b](https://github.com/Sogni-AI/sogni-client/commit/e2f9a4b012340a4501145dcb33db9227c4347ff7))
* **projects:** forward billing mode metadata ([975fdb0](https://github.com/Sogni-AI/sogni-client/commit/975fdb09adcbd74c11fa6786edb6f1d2392583eb))
* **release:** trigger main stable package publish ([9e917e0](https://github.com/Sogni-AI/sogni-client/commit/9e917e0c6e6c4f9261f9741d4354fb49de6bb34d))
* **release:** trigger stable SDK publish ([ce5fbf3](https://github.com/Sogni-AI/sogni-client/commit/ce5fbf32414e9f8ff786484259d69b6eb94c5999))
* **subscription:** accept unlimited_pro tier in isUnlimited getter ([dd60513](https://github.com/Sogni-AI/sogni-client/commit/dd60513650071a46a2e43f7d81bae96026c4af93))
* **subscription:** align entitlement SDK surface ([df2b752](https://github.com/Sogni-AI/sogni-client/commit/df2b7527f479778f073ac8f05b39912e84874666))
* **workflows:** pass billing mode through durable workflows ([70ad0ad](https://github.com/Sogni-AI/sogni-client/commit/70ad0ad45c36810397f7c7e83925c94150d909ba))


### Features

* **account:** accept chat checkout redirect target ([3900336](https://github.com/Sogni-AI/sogni-client/commit/390033692aaa46eff521030d80ba712f15bd3302))
* **account:** add subscription entitlement accessors ([22682c4](https://github.com/Sogni-AI/sogni-client/commit/22682c4ac8a970b4189ec94ea9f7bc3fa215533e))
* **account:** add trial eligibility, device-id, and startTrial checkout ([6564c82](https://github.com/Sogni-AI/sogni-client/commit/6564c8225aec37245a4c4a051119a48da6fc14a5))
* **account:** guard subscription writes against stale transports ([c60af1f](https://github.com/Sogni-AI/sogni-client/commit/c60af1ff4e4a9a8af1a8e2393899026f176a3f53))
* add Seedance Mini routing ([11c2855](https://github.com/Sogni-AI/sogni-client/commit/11c28552ed4834a0861201b305420c9e930f5daf))
* **audio:** prefer ACE-Step XL music models ([ec5a715](https://github.com/Sogni-AI/sogni-client/commit/ec5a71579d04b42863ce9627c8ea4935b0190f70))
* **chat:** carry subscription-limit fields on ChatJobError ([33c7ecd](https://github.com/Sogni-AI/sogni-client/commit/33c7ecdab22c571f6983fbb479bdbb5eb885a672))
* **chat:** forward 4081 limit fields at error call sites ([ef5b66a](https://github.com/Sogni-AI/sogni-client/commit/ef5b66a8b28dd52755f22cf76609258ecf2fe6dc))
* **chat:** preserve job error codes via typed ChatJobError ([dd5ad1d](https://github.com/Sogni-AI/sogni-client/commit/dd5ad1d585c709382547bfa4cff2aa98d734414c))
* **chat:** serialize billingMode on all three chat transports ([787dd43](https://github.com/Sogni-AI/sogni-client/commit/787dd4391dee1735a6d3d3a7953f25ec6c722a4d))
* **examples:** expose Krea 2 style LoRA in text-to-image example ([62aa174](https://github.com/Sogni-AI/sogni-client/commit/62aa17416bd1868e2a62b02993a169a06cd8e9a7))
* **models:** add Krea 2 Turbo image model support ([19572e2](https://github.com/Sogni-AI/sogni-client/commit/19572e214390b79af0138a687c45ec37b26eb4ac))
* **projects:** expose LTX-2.3 v2v outpaint and inpaint controls ([1a60576](https://github.com/Sogni-AI/sogni-client/commit/1a605766e42b6fa5cdedf0a64425deb51cbf81b1))
* **projects:** surface 4081 limit fields on render errors ([13fa158](https://github.com/Sogni-AI/sogni-client/commit/13fa158f00c4e4415bb4d0f3c7eaf9979f1f7d40))
* **socket:** type 4081 limit fields on job error events ([0026438](https://github.com/Sogni-AI/sogni-client/commit/0026438ccbfb1cefe5be38861372d1430ade0eb2))
* **subscription:** add isSubscriptionLimitError helper ([139953b](https://github.com/Sogni-AI/sogni-client/commit/139953bc003aefc2f3ba09f8e4000982a071f7e8))
* **subscription:** add paymentPending to entitlement snapshot ([#17](https://github.com/Sogni-AI/sogni-client/issues/17)) ([792d959](https://github.com/Sogni-AI/sogni-client/commit/792d959710fac8daaf5ea358c2746de916e650e2))
* **subscription:** expose frontier vendor discount in types ([1e06f99](https://github.com/Sogni-AI/sogni-client/commit/1e06f99e54e39c2d09d65263c0ed6a5f52dbac18))
* **subscription:** mirror term, google productId, and manual provider ([78b3114](https://github.com/Sogni-AI/sogni-client/commit/78b311457c71448578b8f561cc7865e7bcaf9f20))
* **subscription:** pending plan-change snapshot fields and grace-period doc fix ([596e4a0](https://github.com/Sogni-AI/sogni-client/commit/596e4a030dc1114e5fdd90d3dce3dd799c5f1ede))
* **subscription:** recognize 4081 feature-gate denial code ([c513fe6](https://github.com/Sogni-AI/sogni-client/commit/c513fe67243c91e0ca8ccb5d301a3be20dcf1486))
* sync socket subscription entitlement ([fa5d24d](https://github.com/Sogni-AI/sogni-client/commit/fa5d24d307992993ac312c3b1e8ab94277529aa4))
* **types:** export subscription billing socket error-code constants ([2fd5af4](https://github.com/Sogni-AI/sogni-client/commit/2fd5af49ffa76d6f1a304c6a06577468f5865c2e))
* **video:** add HappyHorse 1.1 video model routing ([75f2ebe](https://github.com/Sogni-AI/sogni-client/commit/75f2ebea4be8a65d2a055e22d6625c3c1cfcd053))
* **video:** expose Seedance 4K client metadata ([19e1dd5](https://github.com/Sogni-AI/sogni-client/commit/19e1dd5319bd0a859cbae8fb8ff6672ef068fddc))

# [5.1.0-alpha.17](https://github.com/Sogni-AI/sogni-client/compare/v5.1.0-alpha.16...v5.1.0-alpha.17) (2026-07-10)


### Bug Fixes

* **workflows:** pass billing mode through durable workflows ([70ad0ad](https://github.com/Sogni-AI/sogni-client/commit/70ad0ad45c36810397f7c7e83925c94150d909ba))

# [5.1.0-alpha.16](https://github.com/Sogni-AI/sogni-client/compare/v5.1.0-alpha.15...v5.1.0-alpha.16) (2026-06-30)


### Features

* **examples:** expose Krea 2 style LoRA in text-to-image example ([62aa174](https://github.com/Sogni-AI/sogni-client/commit/62aa17416bd1868e2a62b02993a169a06cd8e9a7))

# [5.1.0-alpha.15](https://github.com/Sogni-AI/sogni-client/compare/v5.1.0-alpha.14...v5.1.0-alpha.15) (2026-06-28)


### Bug Fixes

* **deps:** bump @sogni-ai/sogni-protocol to 1.0.0-alpha.9 ([05008b9](https://github.com/Sogni-AI/sogni-client/commit/05008b9fc62f326f52c72d43a1b71e8b9cd3f1f3))


### Features

* **models:** add Krea 2 Turbo image model support ([19572e2](https://github.com/Sogni-AI/sogni-client/commit/19572e214390b79af0138a687c45ec37b26eb4ac))
* **video:** add HappyHorse 1.1 video model routing ([75f2ebe](https://github.com/Sogni-AI/sogni-client/commit/75f2ebea4be8a65d2a055e22d6625c3c1cfcd053))

# [5.1.0-alpha.14](https://github.com/Sogni-AI/sogni-client/compare/v5.1.0-alpha.13...v5.1.0-alpha.14) (2026-06-25)


### Bug Fixes

* **deps:** bump sogni protocol alpha ([e2f9a4b](https://github.com/Sogni-AI/sogni-client/commit/e2f9a4b012340a4501145dcb33db9227c4347ff7))

# [5.1.0-alpha.13](https://github.com/Sogni-AI/sogni-client/compare/v5.1.0-alpha.12...v5.1.0-alpha.13) (2026-06-25)


### Features

* add Seedance Mini routing ([11c2855](https://github.com/Sogni-AI/sogni-client/commit/11c28552ed4834a0861201b305420c9e930f5daf))

# [5.1.0-alpha.12](https://github.com/Sogni-AI/sogni-client/compare/v5.1.0-alpha.11...v5.1.0-alpha.12) (2026-06-25)


### Features

* **subscription:** add paymentPending to entitlement snapshot ([#17](https://github.com/Sogni-AI/sogni-client/issues/17)) ([792d959](https://github.com/Sogni-AI/sogni-client/commit/792d959710fac8daaf5ea358c2746de916e650e2))

# [5.1.0-alpha.11](https://github.com/Sogni-AI/sogni-client/compare/v5.1.0-alpha.10...v5.1.0-alpha.11) (2026-06-25)


### Features

* **video:** expose Seedance 4K client metadata ([19e1dd5](https://github.com/Sogni-AI/sogni-client/commit/19e1dd5319bd0a859cbae8fb8ff6672ef068fddc))

# [5.1.0-alpha.10](https://github.com/Sogni-AI/sogni-client/compare/v5.1.0-alpha.9...v5.1.0-alpha.10) (2026-06-18)


### Features

* **audio:** prefer ACE-Step XL music models ([ec5a715](https://github.com/Sogni-AI/sogni-client/commit/ec5a71579d04b42863ce9627c8ea4935b0190f70))
* **projects:** expose LTX-2.3 v2v outpaint and inpaint controls ([1a60576](https://github.com/Sogni-AI/sogni-client/commit/1a605766e42b6fa5cdedf0a64425deb51cbf81b1))

# [5.1.0-alpha.9](https://github.com/Sogni-AI/sogni-client/compare/v5.1.0-alpha.8...v5.1.0-alpha.9) (2026-06-16)


### Features

* **subscription:** expose frontier vendor discount in types ([1e06f99](https://github.com/Sogni-AI/sogni-client/commit/1e06f99e54e39c2d09d65263c0ed6a5f52dbac18))

# [5.1.0-alpha.8](https://github.com/Sogni-AI/sogni-client/compare/v5.1.0-alpha.7...v5.1.0-alpha.8) (2026-06-16)


### Features

* **chat:** carry subscription-limit fields on ChatJobError ([33c7ecd](https://github.com/Sogni-AI/sogni-client/commit/33c7ecdab22c571f6983fbb479bdbb5eb885a672))
* **chat:** forward 4081 limit fields at error call sites ([ef5b66a](https://github.com/Sogni-AI/sogni-client/commit/ef5b66a8b28dd52755f22cf76609258ecf2fe6dc))
* **projects:** surface 4081 limit fields on render errors ([13fa158](https://github.com/Sogni-AI/sogni-client/commit/13fa158f00c4e4415bb4d0f3c7eaf9979f1f7d40))
* **socket:** type 4081 limit fields on job error events ([0026438](https://github.com/Sogni-AI/sogni-client/commit/0026438ccbfb1cefe5be38861372d1430ade0eb2))
* **subscription:** add isSubscriptionLimitError helper ([139953b](https://github.com/Sogni-AI/sogni-client/commit/139953bc003aefc2f3ba09f8e4000982a071f7e8))
* **subscription:** recognize 4081 feature-gate denial code ([c513fe6](https://github.com/Sogni-AI/sogni-client/commit/c513fe67243c91e0ca8ccb5d301a3be20dcf1486))

# [5.1.0-alpha.7](https://github.com/Sogni-AI/sogni-client/compare/v5.1.0-alpha.6...v5.1.0-alpha.7) (2026-06-12)


### Bug Fixes

* **account:** map real socket entitlement status domain without dropping fields ([c2e7499](https://github.com/Sogni-AI/sogni-client/commit/c2e7499c5d254e8ce61da257b44307bca97ea56c))


### Features

* **account:** accept chat checkout redirect target ([3900336](https://github.com/Sogni-AI/sogni-client/commit/390033692aaa46eff521030d80ba712f15bd3302))
* **account:** guard subscription writes against stale transports ([c60af1f](https://github.com/Sogni-AI/sogni-client/commit/c60af1ff4e4a9a8af1a8e2393899026f176a3f53))
* **chat:** preserve job error codes via typed ChatJobError ([dd5ad1d](https://github.com/Sogni-AI/sogni-client/commit/dd5ad1d585c709382547bfa4cff2aa98d734414c))
* **chat:** serialize billingMode on all three chat transports ([787dd43](https://github.com/Sogni-AI/sogni-client/commit/787dd4391dee1735a6d3d3a7953f25ec6c722a4d))
* **types:** export subscription billing socket error-code constants ([2fd5af4](https://github.com/Sogni-AI/sogni-client/commit/2fd5af49ffa76d6f1a304c6a06577468f5865c2e))

# [5.1.0-alpha.6](https://github.com/Sogni-AI/sogni-client/compare/v5.1.0-alpha.5...v5.1.0-alpha.6) (2026-06-12)


### Features

* sync socket subscription entitlement ([fa5d24d](https://github.com/Sogni-AI/sogni-client/commit/fa5d24d307992993ac312c3b1e8ab94277529aa4))

# [5.1.0-alpha.5](https://github.com/Sogni-AI/sogni-client/compare/v5.1.0-alpha.4...v5.1.0-alpha.5) (2026-06-11)


### Features

* **subscription:** pending plan-change snapshot fields and grace-period doc fix ([596e4a0](https://github.com/Sogni-AI/sogni-client/commit/596e4a030dc1114e5fdd90d3dce3dd799c5f1ede))

# [5.1.0-alpha.4](https://github.com/Sogni-AI/sogni-client/compare/v5.1.0-alpha.3...v5.1.0-alpha.4) (2026-06-11)


### Bug Fixes

* **projects:** forward billing mode metadata ([975fdb0](https://github.com/Sogni-AI/sogni-client/commit/975fdb09adcbd74c11fa6786edb6f1d2392583eb))

# [5.1.0-alpha.3](https://github.com/Sogni-AI/sogni-client/compare/v5.1.0-alpha.2...v5.1.0-alpha.3) (2026-06-10)


### Features

* **subscription:** mirror term, google productId, and manual provider ([78b3114](https://github.com/Sogni-AI/sogni-client/commit/78b311457c71448578b8f561cc7865e7bcaf9f20))

# [5.1.0-alpha.2](https://github.com/Sogni-AI/sogni-client/compare/v5.1.0-alpha.1...v5.1.0-alpha.2) (2026-06-10)


### Bug Fixes

* **account:** correct trial usage SDK surface and eligibility reason docs ([222252d](https://github.com/Sogni-AI/sogni-client/commit/222252d87305f72b0be71f23b26a6607ad25bf46))


### Features

* **account:** add trial eligibility, device-id, and startTrial checkout ([6564c82](https://github.com/Sogni-AI/sogni-client/commit/6564c8225aec37245a4c4a051119a48da6fc14a5))

# [5.1.0-alpha.1](https://github.com/Sogni-AI/sogni-client/compare/v5.0.0...v5.1.0-alpha.1) (2026-06-05)


### Bug Fixes

* **subscription:** accept unlimited_pro tier in isUnlimited getter ([dd60513](https://github.com/Sogni-AI/sogni-client/commit/dd60513650071a46a2e43f7d81bae96026c4af93))
* **subscription:** align entitlement SDK surface ([df2b752](https://github.com/Sogni-AI/sogni-client/commit/df2b7527f479778f073ac8f05b39912e84874666))


### Features

* **account:** add subscription entitlement accessors ([22682c4](https://github.com/Sogni-AI/sogni-client/commit/22682c4ac8a970b4189ec94ea9f7bc3fa215533e))

# [5.0.0](https://github.com/Sogni-AI/sogni-client/compare/v4.1.1...v5.0.0) (2026-05-29)


* feat!: align SogniTools surface to canonical 24 tools, remove buildSogniTools ([2f04de9](https://github.com/Sogni-AI/sogni-client/commit/2f04de9fdb4d4423f3c46426488d6c520522c62f))


### Bug Fixes

* align Seedance routing and estimates ([93c3315](https://github.com/Sogni-AI/sogni-client/commit/93c3315352b014ce04583bbf7342691f4b88b63f))
* align Seedance video tool handling ([337af3a](https://github.com/Sogni-AI/sogni-client/commit/337af3ad0aaf9e0ddc15d6f01c4f235691806e71))
* allow up to 20s duration for Wan Animate Move/Replace models (321 frames) ([23897fa](https://github.com/Sogni-AI/sogni-client/commit/23897fa3eeacc997548390d4a41569a424ba1485))
* **build:** run codegen on prepare and watch to populate generated manifest ([89734d5](https://github.com/Sogni-AI/sogni-client/commit/89734d5327135be2fc8ddb3575c8d57bf56089b9))
* **chat:** align hosted creative tool surfaces ([6e9e094](https://github.com/Sogni-AI/sogni-client/commit/6e9e094803bad7fdda994103f12bd40f726ae08e))
* **chat:** validate remote media inputs ([daa078d](https://github.com/Sogni-AI/sogni-client/commit/daa078de22919698d87d1669298658a268565653))
* **client:** preserve auth and surface upstream status on transient errors ([f9145ce](https://github.com/Sogni-AI/sogni-client/commit/f9145ce7593fa9564ec5b047114d215c388ed27c))
* **client:** preserve external job progress ([6390c16](https://github.com/Sogni-AI/sogni-client/commit/6390c165b9c492b8fa0df07b331cb6193c8b3916))
* **coordinator:** re-elect primary before forwarding requests after stale heartbeat ([4819364](https://github.com/Sogni-AI/sogni-client/commit/48193641cfa4f5fb72d3822c5446cf280939ec51))
* **deps:** bump @sogni-ai/sogni-protocol to ^1.0.0-alpha.3 ([c8c2b91](https://github.com/Sogni-AI/sogni-client/commit/c8c2b917e51cc170b41848a12342962964acd668))
* **deps:** bump sogni protocol to 1.0.0-alpha.6 ([6121018](https://github.com/Sogni-AI/sogni-client/commit/6121018d2ad42769a21b882ea13f6bce67ae5f40))
* **deps:** make sogni-protocol a regular dependency so CI install resolves ([b4d428b](https://github.com/Sogni-AI/sogni-client/commit/b4d428b675ecf143e0174652dd132b0bb76449fc))
* **deps:** pin sogni protocol alpha ([ceef1ef](https://github.com/Sogni-AI/sogni-client/commit/ceef1ef3dfb12fde4d2caff417042ed80daaa436))
* **deps:** point dev file:// at the renamed sogni-intelligence-client dir ([9e11029](https://github.com/Sogni-AI/sogni-client/commit/9e11029e0439c1140a7b85e4d3d7897e59ea3bac))
* **deps:** point file:// at canonical wrapper path ([173cff2](https://github.com/Sogni-AI/sogni-client/commit/173cff2eb35d711516acd59905012a87ad63ccb2))
* **deps:** regenerate lockfile to match renamed sogni-intelligence-client sibling ([d195c2f](https://github.com/Sogni-AI/sogni-client/commit/d195c2f238f72a41da06fb2f0a7c26556cc6724a))
* **deps:** regenerate lockfile to resolve sogni-protocol from npm registry ([4159987](https://github.com/Sogni-AI/sogni-client/commit/41599870e73512c32439c34c1b923f563a35bc0d))
* **deps:** update protocol dependency ([7e0b931](https://github.com/Sogni-AI/sogni-client/commit/7e0b931755c065941ee4b8bf1b8fc5c9dc16358f))
* **deps:** update protocol dependency ([a8d5a8f](https://github.com/Sogni-AI/sogni-client/commit/a8d5a8f5fa51bdd485ecaac362f35134aa8b3cfb))
* document monthly free Spark credits ([9a89533](https://github.com/Sogni-AI/sogni-client/commit/9a89533d3c12d05eec8b2ddf61b654879fcef243))
* **esm:** add .js extensions to relative imports for Node ESM resolver ([0577b73](https://github.com/Sogni-AI/sogni-client/commit/0577b73923f8ca2e900ad098699445e9746d8cdb))
* **examples:** prepare sound-to-video audio uploads ([52e6cc2](https://github.com/Sogni-AI/sogni-client/commit/52e6cc210e67da49742229a9d1ff2d0edd5e14fa))
* **projects:** share negative prompt params ([9545e95](https://github.com/Sogni-AI/sogni-client/commit/9545e956ccedecff499d00e8ad02b8c877aacf11))
* report socket connecting state ([e71ad74](https://github.com/Sogni-AI/sogni-client/commit/e71ad743324f61a706282d26a92a791813d0b172))
* **seedance:** omit negative prompt in example workflow ([07a0973](https://github.com/Sogni-AI/sogni-client/commit/07a0973dfebd44b082ebc3b6883fd21b1761d576))
* update gpt-image-2 hosted tool guidance ([e346969](https://github.com/Sogni-AI/sogni-client/commit/e346969d8898d5a78ffd026bb0f2839a68366428))
* update LTX-2.3 dev defaults to match tuned workflow parameters ([7ca69ab](https://github.com/Sogni-AI/sogni-client/commit/7ca69ab828bf821cf19438687d0eecd090a7e54c))
* use thinkingComplexDefault in LLMModelInfo cost estimates ([162011f](https://github.com/Sogni-AI/sogni-client/commit/162011f698b56229629cea8d09fad1b3e313294f))
* validate inline media inputs for tools and vision requests ([c4bd7c1](https://github.com/Sogni-AI/sogni-client/commit/c4bd7c15cd530896065cf5ed41cd280b5db63938))
* **websocket:** preserve primary tab on new-tab open, fix promoted-primary rebind ([b74382a](https://github.com/Sogni-AI/sogni-client/commit/b74382a1b3bc02d61257bc3158ecbd96c10dee57))
* **websocket:** replay sticky socket state to late-joining secondary tabs ([9bbc53d](https://github.com/Sogni-AI/sogni-client/commit/9bbc53d05e7acb4753c2e47aeb1792937f1ec2ed))
* **workflows:** unwrap templates api `{status,data}` envelope ([61480b5](https://github.com/Sogni-AI/sogni-client/commit/61480b5d741bcbd45f82d09f3246dafbd95bb718))


### Features

* add ID-LoRA speaker identity transfer support (referenceAudioIdentity) ([4969cce](https://github.com/Sogni-AI/sogni-client/commit/4969cce72c46d7527a8d66ff251adc1e9d022013))
* add replay records API ([ef98975](https://github.com/Sogni-AI/sogni-client/commit/ef98975a618523e23799aa28ab292609cbe32de6))
* add top_k parameter and server-provided sampling defaults for thinking modes ([ad4ac85](https://github.com/Sogni-AI/sogni-client/commit/ad4ac85e75fad0c7d18af976fe03d4d90c6c5f3d))
* **alpha:** merge agentic harness refactor ([e4e1ddc](https://github.com/Sogni-AI/sogni-client/commit/e4e1ddcc4b1cd1272ed7ccc8c4b68ee5a9f7df8c))
* centralize chat model routing ([51a0841](https://github.com/Sogni-AI/sogni-client/commit/51a084119966fa2239512fdad1e2b549b83bd098))
* **chat-runs:** sdk method for cost-approval resume ([e944765](https://github.com/Sogni-AI/sogni-client/commit/e9447659ac319b1ec9c6010a9449f4030400d1c9))
* **chat,workflows:** default appSource to client.appSource when omitted ([2c45af3](https://github.com/Sogni-AI/sogni-client/commit/2c45af3ad8ae45a6a0b845f1740d1561f5e95b3f))
* **chat:** align hosted tool routing helpers ([bf57eca](https://github.com/Sogni-AI/sogni-client/commit/bf57eca06e255429dd43a4e2614006be774967f3))
* **chat:** expose hosted completions wrapper ([da3799d](https://github.com/Sogni-AI/sogni-client/commit/da3799d2e99877d4bdd1990741611bac6243cdad))
* **chat:** expose server-side Sogni tool controls ([7218ee7](https://github.com/Sogni-AI/sogni-client/commit/7218ee7f7cd11b85e2f3c7c1dd42fc68c89734bf))
* **chat:** plumb response_format through createCompletion ([b711a68](https://github.com/Sogni-AI/sogni-client/commit/b711a68e4dc7fc27d8d781f8cab40f74b23393eb))
* **chat:** replace hostedToolValidation codegen with re-export ([f2fae51](https://github.com/Sogni-AI/sogni-client/commit/f2fae51bcbb42e85077cbe9deaff92f3aac17cd0))
* **chat:** update creative workflow client metadata ([bda4a28](https://github.com/Sogni-AI/sogni-client/commit/bda4a28a78dcce41c4bf0fd796767019f8d69ce8))
* **client:** expose GPT Image 2 project options ([5f8ff31](https://github.com/Sogni-AI/sogni-client/commit/5f8ff31d147c6869b9d7a238a45b117fee80fea1))
* **client:** route GPT Image 2 aliases ([a946fe2](https://github.com/Sogni-AI/sogni-client/commit/a946fe2ae556a1d9d788d3bc0c3c7c0e223996f1))
* expand chat sogni media tools ([fb0d6c7](https://github.com/Sogni-AI/sogni-client/commit/fb0d6c77e4b73fbbe57d8b64b4a37bb610eb8c68))
* **exports:** expose additional SDK root types ([761cb4e](https://github.com/Sogni-AI/sogni-client/commit/761cb4ef363fb748168b525c430b5aac2642618d))
* forward runtimeConfig to chat runs for cloud executor parity ([c8002df](https://github.com/Sogni-AI/sogni-client/commit/c8002df94bc4cd1e163956803a9d237b64dc9f61))
* generate hosted chat tool definitions ([2e56f57](https://github.com/Sogni-AI/sogni-client/commit/2e56f57a9f1acb72ce6c2d4744edaa291fc19582))
* **sdk:** add durable chat runs, flatten creative workflows, dual ESM build ([03d37d7](https://github.com/Sogni-AI/sogni-client/commit/03d37d7e873e3e6ac8718b407fd612bab757907b))
* **sdk:** add socket event subscription controls ([a450acd](https://github.com/Sogni-AI/sogni-client/commit/a450acd22087a690657c82de8e20cda96cd81512))
* **sdk:** re-export ChatResponseFormat type from package root ([b48849c](https://github.com/Sogni-AI/sogni-client/commit/b48849c517375d7879d55653398a65f0d93f161c))
* **seedance:** add guided partner video workflow ([36b8880](https://github.com/Sogni-AI/sogni-client/commit/36b8880f6fd33e3cfc7eeb0a828a2f3663c57996))
* **seedance:** support multimodal context references ([4f1a0ec](https://github.com/Sogni-AI/sogni-client/commit/4f1a0ecfbb958bfc8f5d4e2e43f79fee718314dc))
* update qwen3.6 chat presets and examples ([96b3e23](https://github.com/Sogni-AI/sogni-client/commit/96b3e23169780874ca8273305e2fd4171d0d8dd3))
* **workflows:** add templates CRUD, resume, reseed, and template-id runs ([fbec2b7](https://github.com/Sogni-AI/sogni-client/commit/fbec2b756df10cac3455626cd314a0fdbbde5982))


### BREAKING CHANGES

* buildSogniTools is no longer exported. Replace
buildSogniTools(availableModels) with SogniTools.all, or set
sogni_tools: 'creative-tools' on chat.hosted.create() / chat.runs.create()
for server-side injection.

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>

# [5.0.0-alpha.17](https://github.com/Sogni-AI/sogni-client/compare/v5.0.0-alpha.16...v5.0.0-alpha.17) (2026-05-28)


### Bug Fixes

* report socket connecting state ([e71ad74](https://github.com/Sogni-AI/sogni-client/commit/e71ad743324f61a706282d26a92a791813d0b172))

# [5.0.0-alpha.16](https://github.com/Sogni-AI/sogni-client/compare/v5.0.0-alpha.15...v5.0.0-alpha.16) (2026-05-28)


### Bug Fixes

* **websocket:** replay sticky socket state to late-joining secondary tabs ([9bbc53d](https://github.com/Sogni-AI/sogni-client/commit/9bbc53d05e7acb4753c2e47aeb1792937f1ec2ed))

# [5.0.0-alpha.15](https://github.com/Sogni-AI/sogni-client/compare/v5.0.0-alpha.14...v5.0.0-alpha.15) (2026-05-24)


### Bug Fixes

* **deps:** bump sogni protocol to 1.0.0-alpha.6 ([6121018](https://github.com/Sogni-AI/sogni-client/commit/6121018d2ad42769a21b882ea13f6bce67ae5f40))

# [5.0.0-alpha.14](https://github.com/Sogni-AI/sogni-client/compare/v5.0.0-alpha.13...v5.0.0-alpha.14) (2026-05-24)


### Bug Fixes

* **deps:** pin sogni protocol alpha ([ceef1ef](https://github.com/Sogni-AI/sogni-client/commit/ceef1ef3dfb12fde4d2caff417042ed80daaa436))

# [5.0.0-alpha.13](https://github.com/Sogni-AI/sogni-client/compare/v5.0.0-alpha.12...v5.0.0-alpha.13) (2026-05-23)


### Bug Fixes

* **deps:** update protocol dependency ([7e0b931](https://github.com/Sogni-AI/sogni-client/commit/7e0b931755c065941ee4b8bf1b8fc5c9dc16358f))

# [5.0.0-alpha.12](https://github.com/Sogni-AI/sogni-client/compare/v5.0.0-alpha.11...v5.0.0-alpha.12) (2026-05-21)


### Bug Fixes

* **deps:** update protocol dependency ([a8d5a8f](https://github.com/Sogni-AI/sogni-client/commit/a8d5a8f5fa51bdd485ecaac362f35134aa8b3cfb))

# [5.0.0-alpha.11](https://github.com/Sogni-AI/sogni-client/compare/v5.0.0-alpha.10...v5.0.0-alpha.11) (2026-05-20)


### Bug Fixes

* **coordinator:** re-elect primary before forwarding requests after stale heartbeat ([4819364](https://github.com/Sogni-AI/sogni-client/commit/48193641cfa4f5fb72d3822c5446cf280939ec51))


### Features

* **chat,workflows:** default appSource to client.appSource when omitted ([2c45af3](https://github.com/Sogni-AI/sogni-client/commit/2c45af3ad8ae45a6a0b845f1740d1561f5e95b3f))

# [5.0.0-alpha.10](https://github.com/Sogni-AI/sogni-client/compare/v5.0.0-alpha.9...v5.0.0-alpha.10) (2026-05-20)


### Bug Fixes

* **esm:** add .js extensions to relative imports for Node ESM resolver ([0577b73](https://github.com/Sogni-AI/sogni-client/commit/0577b73923f8ca2e900ad098699445e9746d8cdb))

# [5.0.0-alpha.9](https://github.com/Sogni-AI/sogni-client/compare/v5.0.0-alpha.8...v5.0.0-alpha.9) (2026-05-19)


### Bug Fixes

* **deps:** bump @sogni-ai/sogni-protocol to ^1.0.0-alpha.3 ([c8c2b91](https://github.com/Sogni-AI/sogni-client/commit/c8c2b917e51cc170b41848a12342962964acd668))

# [5.0.0-alpha.8](https://github.com/Sogni-AI/sogni-client/compare/v5.0.0-alpha.7...v5.0.0-alpha.8) (2026-05-19)


### Bug Fixes

* **workflows:** unwrap templates api `{status,data}` envelope ([61480b5](https://github.com/Sogni-AI/sogni-client/commit/61480b5d741bcbd45f82d09f3246dafbd95bb718))

# [5.0.0-alpha.7](https://github.com/Sogni-AI/sogni-client/compare/v5.0.0-alpha.6...v5.0.0-alpha.7) (2026-05-19)


### Bug Fixes

* **client:** preserve auth and surface upstream status on transient errors ([f9145ce](https://github.com/Sogni-AI/sogni-client/commit/f9145ce7593fa9564ec5b047114d215c388ed27c))

# [5.0.0-alpha.6](https://github.com/Sogni-AI/sogni-client/compare/v5.0.0-alpha.5...v5.0.0-alpha.6) (2026-05-18)


### Features

* **exports:** expose additional SDK root types ([761cb4e](https://github.com/Sogni-AI/sogni-client/commit/761cb4ef363fb748168b525c430b5aac2642618d))

# [5.0.0-alpha.5](https://github.com/Sogni-AI/sogni-client/compare/v5.0.0-alpha.4...v5.0.0-alpha.5) (2026-05-18)


### Bug Fixes

* **build:** run codegen on prepare and watch to populate generated manifest ([89734d5](https://github.com/Sogni-AI/sogni-client/commit/89734d5327135be2fc8ddb3575c8d57bf56089b9))
* **deps:** make sogni-protocol a regular dependency so CI install resolves ([b4d428b](https://github.com/Sogni-AI/sogni-client/commit/b4d428b675ecf143e0174652dd132b0bb76449fc))
* **deps:** regenerate lockfile to resolve sogni-protocol from npm registry ([4159987](https://github.com/Sogni-AI/sogni-client/commit/41599870e73512c32439c34c1b923f563a35bc0d))

# [5.0.0-alpha.4](https://github.com/Sogni-AI/sogni-client/compare/v5.0.0-alpha.3...v5.0.0-alpha.4) (2026-05-16)


### Bug Fixes

* **deps:** point dev file:// at the renamed sogni-intelligence-client dir ([9e11029](https://github.com/Sogni-AI/sogni-client/commit/9e11029e0439c1140a7b85e4d3d7897e59ea3bac))
* **deps:** point file:// at canonical wrapper path ([173cff2](https://github.com/Sogni-AI/sogni-client/commit/173cff2eb35d711516acd59905012a87ad63ccb2))
* **deps:** regenerate lockfile to match renamed sogni-intelligence-client sibling ([d195c2f](https://github.com/Sogni-AI/sogni-client/commit/d195c2f238f72a41da06fb2f0a7c26556cc6724a))


### Features

* **chat:** replace hostedToolValidation codegen with re-export ([f2fae51](https://github.com/Sogni-AI/sogni-client/commit/f2fae51bcbb42e85077cbe9deaff92f3aac17cd0))

# [5.0.0-alpha.3](https://github.com/Sogni-AI/sogni-client/compare/v5.0.0-alpha.2...v5.0.0-alpha.3) (2026-05-16)


### Features

* **chat-runs:** sdk method for cost-approval resume ([e944765](https://github.com/Sogni-AI/sogni-client/commit/e9447659ac319b1ec9c6010a9449f4030400d1c9))

# [5.0.0-alpha.2](https://github.com/Sogni-AI/sogni-client/compare/v5.0.0-alpha.1...v5.0.0-alpha.2) (2026-05-16)


### Features

* forward runtimeConfig to chat runs for cloud executor parity ([c8002df](https://github.com/Sogni-AI/sogni-client/commit/c8002df94bc4cd1e163956803a9d237b64dc9f61))

# [5.0.0-alpha.1](https://github.com/Sogni-AI/sogni-client/compare/v4.2.0-alpha.26...v5.0.0-alpha.1) (2026-05-15)


* feat!: align SogniTools surface to canonical 24 tools, remove buildSogniTools ([2f04de9](https://github.com/Sogni-AI/sogni-client/commit/2f04de9fdb4d4423f3c46426488d6c520522c62f))


### BREAKING CHANGES

* buildSogniTools is no longer exported. Replace
buildSogniTools(availableModels) with SogniTools.all, or set
sogni_tools: 'creative-tools' on chat.hosted.create() / chat.runs.create()
for server-side injection.

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>

# [4.2.0-alpha.26](https://github.com/Sogni-AI/sogni-client/compare/v4.2.0-alpha.25...v4.2.0-alpha.26) (2026-05-15)


### Features

* add replay records API ([ef98975](https://github.com/Sogni-AI/sogni-client/commit/ef98975a618523e23799aa28ab292609cbe32de6))

# [4.2.0-alpha.25](https://github.com/Sogni-AI/sogni-client/compare/v4.2.0-alpha.24...v4.2.0-alpha.25) (2026-05-15)


### Features

* **workflows:** add templates CRUD, resume, reseed, and template-id runs ([fbec2b7](https://github.com/Sogni-AI/sogni-client/commit/fbec2b756df10cac3455626cd314a0fdbbde5982))

# [4.2.0-alpha.24](https://github.com/Sogni-AI/sogni-client/compare/v4.2.0-alpha.23...v4.2.0-alpha.24) (2026-05-15)


### Bug Fixes

* **websocket:** preserve primary tab on new-tab open, fix promoted-primary rebind ([b74382a](https://github.com/Sogni-AI/sogni-client/commit/b74382a1b3bc02d61257bc3158ecbd96c10dee57))

# [4.2.0-alpha.23](https://github.com/Sogni-AI/sogni-client/compare/v4.2.0-alpha.22...v4.2.0-alpha.23) (2026-05-15)


### Bug Fixes

* **chat:** validate remote media inputs ([daa078d](https://github.com/Sogni-AI/sogni-client/commit/daa078de22919698d87d1669298658a268565653))

# [4.2.0-alpha.22](https://github.com/Sogni-AI/sogni-client/compare/v4.2.0-alpha.21...v4.2.0-alpha.22) (2026-05-15)


### Features

* **sdk:** add durable chat runs, flatten creative workflows, dual ESM build ([03d37d7](https://github.com/Sogni-AI/sogni-client/commit/03d37d7e873e3e6ac8718b407fd612bab757907b))

# [4.2.0-alpha.21](https://github.com/Sogni-AI/sogni-client/compare/v4.2.0-alpha.20...v4.2.0-alpha.21) (2026-05-14)


### Bug Fixes

* **chat:** align hosted creative tool surfaces ([6e9e094](https://github.com/Sogni-AI/sogni-client/commit/6e9e094803bad7fdda994103f12bd40f726ae08e))


### Features

* **chat:** expose hosted completions wrapper ([da3799d](https://github.com/Sogni-AI/sogni-client/commit/da3799d2e99877d4bdd1990741611bac6243cdad))

# [4.2.0-alpha.20](https://github.com/Sogni-AI/sogni-client/compare/v4.2.0-alpha.19...v4.2.0-alpha.20) (2026-05-12)


### Features

* **sdk:** add socket event subscription controls ([a450acd](https://github.com/Sogni-AI/sogni-client/commit/a450acd22087a690657c82de8e20cda96cd81512))

# [4.2.0-alpha.19](https://github.com/Sogni-AI/sogni-client/compare/v4.2.0-alpha.18...v4.2.0-alpha.19) (2026-05-11)


### Features

* **sdk:** re-export ChatResponseFormat type from package root ([b48849c](https://github.com/Sogni-AI/sogni-client/commit/b48849c517375d7879d55653398a65f0d93f161c))

# [4.2.0-alpha.18](https://github.com/Sogni-AI/sogni-client/compare/v4.2.0-alpha.17...v4.2.0-alpha.18) (2026-05-09)


### Bug Fixes

* **examples:** prepare sound-to-video audio uploads ([52e6cc2](https://github.com/Sogni-AI/sogni-client/commit/52e6cc210e67da49742229a9d1ff2d0edd5e14fa))

# [4.2.0-alpha.17](https://github.com/Sogni-AI/sogni-client/compare/v4.2.0-alpha.16...v4.2.0-alpha.17) (2026-05-09)


### Features

* **alpha:** merge agentic harness refactor ([e4e1ddc](https://github.com/Sogni-AI/sogni-client/commit/e4e1ddcc4b1cd1272ed7ccc8c4b68ee5a9f7df8c))
* **chat:** plumb response_format through createCompletion ([b711a68](https://github.com/Sogni-AI/sogni-client/commit/b711a68e4dc7fc27d8d781f8cab40f74b23393eb))

# [4.2.0-alpha.16](https://github.com/Sogni-AI/sogni-client/compare/v4.2.0-alpha.15...v4.2.0-alpha.16) (2026-05-06)


### Bug Fixes

* **client:** preserve external job progress ([6390c16](https://github.com/Sogni-AI/sogni-client/commit/6390c165b9c492b8fa0df07b331cb6193c8b3916))

# [4.2.0-alpha.15](https://github.com/Sogni-AI/sogni-client/compare/v4.2.0-alpha.14...v4.2.0-alpha.15) (2026-05-04)


### Bug Fixes

* update gpt-image-2 hosted tool guidance ([e346969](https://github.com/Sogni-AI/sogni-client/commit/e346969d8898d5a78ffd026bb0f2839a68366428))

# [4.2.0-alpha.14](https://github.com/Sogni-AI/sogni-client/compare/v4.2.0-alpha.13...v4.2.0-alpha.14) (2026-05-04)


### Features

* **chat:** update creative workflow client metadata ([bda4a28](https://github.com/Sogni-AI/sogni-client/commit/bda4a28a78dcce41c4bf0fd796767019f8d69ce8))

# [4.2.0-alpha.13](https://github.com/Sogni-AI/sogni-client/compare/v4.2.0-alpha.12...v4.2.0-alpha.13) (2026-05-04)


### Features

* **client:** expose GPT Image 2 project options ([5f8ff31](https://github.com/Sogni-AI/sogni-client/commit/5f8ff31d147c6869b9d7a238a45b117fee80fea1))
* **client:** route GPT Image 2 aliases ([a946fe2](https://github.com/Sogni-AI/sogni-client/commit/a946fe2ae556a1d9d788d3bc0c3c7c0e223996f1))

# [4.2.0-alpha.12](https://github.com/Sogni-AI/sogni-client/compare/v4.2.0-alpha.11...v4.2.0-alpha.12) (2026-05-03)


### Bug Fixes

* align Seedance routing and estimates ([93c3315](https://github.com/Sogni-AI/sogni-client/commit/93c3315352b014ce04583bbf7342691f4b88b63f))

# [4.2.0-alpha.11](https://github.com/Sogni-AI/sogni-client/compare/v4.2.0-alpha.10...v4.2.0-alpha.11) (2026-05-01)


### Bug Fixes

* document monthly free Spark credits ([9a89533](https://github.com/Sogni-AI/sogni-client/commit/9a89533d3c12d05eec8b2ddf61b654879fcef243))

# [4.2.0-alpha.10](https://github.com/Sogni-AI/sogni-client/compare/v4.2.0-alpha.9...v4.2.0-alpha.10) (2026-05-01)


### Features

* **seedance:** add guided partner video workflow ([36b8880](https://github.com/Sogni-AI/sogni-client/commit/36b8880f6fd33e3cfc7eeb0a828a2f3663c57996))

# [4.2.0-alpha.9](https://github.com/Sogni-AI/sogni-client/compare/v4.2.0-alpha.8...v4.2.0-alpha.9) (2026-04-30)


### Bug Fixes

* **seedance:** omit negative prompt in example workflow ([07a0973](https://github.com/Sogni-AI/sogni-client/commit/07a0973dfebd44b082ebc3b6883fd21b1761d576))

# [4.2.0-alpha.8](https://github.com/Sogni-AI/sogni-client/compare/v4.2.0-alpha.7...v4.2.0-alpha.8) (2026-04-30)


### Bug Fixes

* **projects:** share negative prompt params ([9545e95](https://github.com/Sogni-AI/sogni-client/commit/9545e956ccedecff499d00e8ad02b8c877aacf11))


### Features

* **seedance:** support multimodal context references ([4f1a0ec](https://github.com/Sogni-AI/sogni-client/commit/4f1a0ecfbb958bfc8f5d4e2e43f79fee718314dc))

# [4.2.0-alpha.7](https://github.com/Sogni-AI/sogni-client/compare/v4.2.0-alpha.6...v4.2.0-alpha.7) (2026-04-30)


### Bug Fixes

* align Seedance video tool handling ([337af3a](https://github.com/Sogni-AI/sogni-client/commit/337af3ad0aaf9e0ddc15d6f01c4f235691806e71))

# [4.2.0-alpha.6](https://github.com/Sogni-AI/sogni-client/compare/v4.2.0-alpha.5...v4.2.0-alpha.6) (2026-04-30)


### Features

* centralize chat model routing ([51a0841](https://github.com/Sogni-AI/sogni-client/commit/51a084119966fa2239512fdad1e2b549b83bd098))
* **chat:** align hosted tool routing helpers ([bf57eca](https://github.com/Sogni-AI/sogni-client/commit/bf57eca06e255429dd43a4e2614006be774967f3))
* **chat:** expose server-side Sogni tool controls ([7218ee7](https://github.com/Sogni-AI/sogni-client/commit/7218ee7f7cd11b85e2f3c7c1dd42fc68c89734bf))
* generate hosted chat tool definitions ([2e56f57](https://github.com/Sogni-AI/sogni-client/commit/2e56f57a9f1acb72ce6c2d4744edaa291fc19582))

# [4.2.0-alpha.5](https://github.com/Sogni-AI/sogni-client/compare/v4.2.0-alpha.4...v4.2.0-alpha.5) (2026-04-22)


### Bug Fixes

* validate inline media inputs for tools and vision requests ([c4bd7c1](https://github.com/Sogni-AI/sogni-client/commit/c4bd7c15cd530896065cf5ed41cd280b5db63938))

# [4.2.0-alpha.4](https://github.com/Sogni-AI/sogni-client/compare/v4.2.0-alpha.3...v4.2.0-alpha.4) (2026-04-22)


### Features

* expand chat sogni media tools ([fb0d6c7](https://github.com/Sogni-AI/sogni-client/commit/fb0d6c77e4b73fbbe57d8b64b4a37bb610eb8c68))

# [4.2.0-alpha.3](https://github.com/Sogni-AI/sogni-client/compare/v4.2.0-alpha.2...v4.2.0-alpha.3) (2026-04-20)


### Bug Fixes

* use thinkingComplexDefault in LLMModelInfo cost estimates ([162011f](https://github.com/Sogni-AI/sogni-client/commit/162011f698b56229629cea8d09fad1b3e313294f))

# [4.2.0-alpha.2](https://github.com/Sogni-AI/sogni-client/compare/v4.2.0-alpha.1...v4.2.0-alpha.2) (2026-04-20)


### Features

* update qwen3.6 chat presets and examples ([96b3e23](https://github.com/Sogni-AI/sogni-client/commit/96b3e23169780874ca8273305e2fd4171d0d8dd3))

# [4.2.0-alpha.1](https://github.com/Sogni-AI/sogni-client/compare/v4.1.1...v4.2.0-alpha.1) (2026-04-06)


### Bug Fixes

* allow up to 20s duration for Wan Animate Move/Replace models (321 frames) ([23897fa](https://github.com/Sogni-AI/sogni-client/commit/23897fa3eeacc997548390d4a41569a424ba1485))
* update LTX-2.3 dev defaults to match tuned workflow parameters ([7ca69ab](https://github.com/Sogni-AI/sogni-client/commit/7ca69ab828bf821cf19438687d0eecd090a7e54c))


### Features

* add ID-LoRA speaker identity transfer support (referenceAudioIdentity) ([4969cce](https://github.com/Sogni-AI/sogni-client/commit/4969cce72c46d7527a8d66ff251adc1e9d022013))
* add top_k parameter and server-provided sampling defaults for thinking modes ([ad4ac85](https://github.com/Sogni-AI/sogni-client/commit/ad4ac85e75fad0c7d18af976fe03d4d90c6c5f3d))

# [4.1.0-alpha.8](https://github.com/Sogni-AI/sogni-client/compare/v4.1.0-alpha.7...v4.1.0-alpha.8) (2026-03-29)


### Features

* add ID-LoRA speaker identity transfer support (referenceAudioIdentity) ([4969cce](https://github.com/Sogni-AI/sogni-client/commit/4969cce72c46d7527a8d66ff251adc1e9d022013))

# [4.1.0-alpha.7](https://github.com/Sogni-AI/sogni-client/compare/v4.1.0-alpha.6...v4.1.0-alpha.7) (2026-03-24)


### Features

* add top_k parameter and server-provided sampling defaults for thinking modes ([ad4ac85](https://github.com/Sogni-AI/sogni-client/commit/ad4ac85e75fad0c7d18af976fe03d4d90c6c5f3d))

# [4.1.0-alpha.6](https://github.com/Sogni-AI/sogni-client/compare/v4.1.0-alpha.5...v4.1.0-alpha.6) (2026-03-23)


### Bug Fixes

* allow up to 20s duration for Wan Animate Move/Replace models (321 frames) ([23897fa](https://github.com/Sogni-AI/sogni-client/commit/23897fa3eeacc997548390d4a41569a424ba1485))
* update LTX-2.3 dev defaults to match tuned workflow parameters ([7ca69ab](https://github.com/Sogni-AI/sogni-client/commit/7ca69ab828bf821cf19438687d0eecd090a7e54c))

## [4.1.1](https://github.com/Sogni-AI/sogni-client/compare/v4.1.0...v4.1.1) (2026-03-25)


### Bug Fixes

* Add dispose() method for server-side instance cleanup ([982ceec](https://github.com/Sogni-AI/sogni-client/commit/982ceec0b066dabd16b6a7136f0ec6f41895e44b))

# [4.1.0](https://github.com/Sogni-AI/sogni-client/compare/v4.0.2...v4.1.0) (2026-03-23)


### Bug Fixes

* add several references to where your API Key can be provisioned ([45f8648](https://github.com/Sogni-AI/sogni-client/commit/45f8648a16816fd9a93bc549639c35b88ee0586c))
* Prevent stack overflow in base64Encode for large payloads ([14e21be](https://github.com/Sogni-AI/sogni-client/commit/14e21beb4ded5114886e9e949c102666d25536af))


### Features

* Add LTX-2.3 model prefix support ([4498827](https://github.com/Sogni-AI/sogni-client/commit/449882721ad9c7d0137814d2d9da830d11194b44))
* Add vision chat support with multimodal image understanding ([8253c1b](https://github.com/Sogni-AI/sogni-client/commit/8253c1b5c84d7c14b834d9e01d86bf832c1574e8))
* Use chat_template_kwargs for thinking mode control ([9387ca4](https://github.com/Sogni-AI/sogni-client/commit/9387ca45f2cd38b6ec0e552ec25c1c4ecfc72c27))

# [4.1.0-alpha.5](https://github.com/Sogni-AI/sogni-client/compare/v4.1.0-alpha.4...v4.1.0-alpha.5) (2026-03-13)


### Bug Fixes

* Incorrect video project estimation for non-Wan models ([8ffc93a](https://github.com/Sogni-AI/sogni-client/commit/8ffc93ab727ed38e50dc56c96a603cd75a9021bb))
* Minor doc update ([5b240fa](https://github.com/Sogni-AI/sogni-client/commit/5b240fa43632f8cb024ab98a222ef3b00f186511))

## [4.0.2](https://github.com/Sogni-AI/sogni-client/compare/v4.0.1...v4.0.2) (2026-03-13)


### Bug Fixes

* Incorrect video project estimation for non-Wan models ([8ffc93a](https://github.com/Sogni-AI/sogni-client/commit/8ffc93ab727ed38e50dc56c96a603cd75a9021bb))

# [4.1.0-alpha.4](https://github.com/Sogni-AI/sogni-client/compare/v4.1.0-alpha.3...v4.1.0-alpha.4) (2026-03-06)


### Features

* Add LTX-2.3 model prefix support ([4498827](https://github.com/Sogni-AI/sogni-client/commit/449882721ad9c7d0137814d2d9da830d11194b44))

# [4.1.0-alpha.3](https://github.com/Sogni-AI/sogni-client/compare/v4.1.0-alpha.2...v4.1.0-alpha.3) (2026-03-05)


### Bug Fixes

* add several references to where your API Key can be provisioned ([45f8648](https://github.com/Sogni-AI/sogni-client/commit/45f8648a16816fd9a93bc549639c35b88ee0586c))

# [4.1.0-alpha.2](https://github.com/Sogni-AI/sogni-client/compare/v4.1.0-alpha.1...v4.1.0-alpha.2) (2026-03-03)


### Features

* Use chat_template_kwargs for thinking mode control ([9387ca4](https://github.com/Sogni-AI/sogni-client/commit/9387ca45f2cd38b6ec0e552ec25c1c4ecfc72c27))

# [4.1.0-alpha.1](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0...v4.1.0-alpha.1) (2026-03-02)


### Bug Fixes

* Prevent stack overflow in base64Encode for large payloads ([14e21be](https://github.com/Sogni-AI/sogni-client/commit/14e21beb4ded5114886e9e949c102666d25536af))


### Features

* Add vision chat support with multimodal image understanding ([8253c1b](https://github.com/Sogni-AI/sogni-client/commit/8253c1b5c84d7c14b834d9e01d86bf832c1574e8))

## [4.0.1](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0...v4.0.1) (2026-03-02)


### Bug Fixes

* Minor doc update ([5b240fa](https://github.com/Sogni-AI/sogni-client/commit/5b240fa43632f8cb024ab98a222ef3b00f186511))

# [4.0.0](https://github.com/Sogni-AI/sogni-client/compare/v3.3.1...v4.0.0) (2026-03-02)


### Bug Fixes

* Accept raw samplers and schedulers for backward compatibility ([8c04552](https://github.com/Sogni-AI/sogni-client/commit/8c04552667fe054e9a330a3aab8fd776060a0ed6))
* Add 'Discrete Flow Sampler (SD3)' to sampler alias ([460b3c2](https://github.com/Sogni-AI/sogni-client/commit/460b3c21c516b1f395041ff588f06f793480cdb1))
* Add `AudioProjectParams` to exports in `index.ts` ([bdbbca7](https://github.com/Sogni-AI/sogni-client/commit/bdbbca7dfe5dde5dd3e379a8209db1b1c41eaaa4))
* add cost estimation, tokenType billing, and worker tracking to Chat API ([8c1059e](https://github.com/Sogni-AI/sogni-client/commit/8c1059ee2bb43505d1e77abc3bccdce73910cb38))
* Add ForgeSampler, ComfySampler, ForgeScheduler, and ComfyScheduler to exports ([ad24b32](https://github.com/Sogni-AI/sogni-client/commit/ad24b326904f7ad67f43c34a0b758ce64e84a8f1))
* Add LTX-2 video model detection support ([7a312d5](https://github.com/Sogni-AI/sogni-client/commit/7a312d560f4169c2593719cefb4b4abf0878bf9b))
* Add numberOfMedia parameter to video project estimation request ([b762e61](https://github.com/Sogni-AI/sogni-client/commit/b762e6130c94a1aa192047c9b14f54dc1acb0191))
* Add sample parameters for Flux ([8e25924](https://github.com/Sogni-AI/sogni-client/commit/8e25924476a1faf1ac432a6490b4d52ac0cf4898))
* Allow 20 seconds duration videos for LTX-2 ([d7ad669](https://github.com/Sogni-AI/sogni-client/commit/d7ad669fd56c0f64f9a8f2a0fa4b4dbe5c4a9683))
* allow i2v workflow to use either referenceImage or referenceImageEnd ([b9f08ef](https://github.com/Sogni-AI/sogni-client/commit/b9f08efa91e92f58280b923c5815c9b6645c5452))
* allow optional referenceImage for v2v pose control ([183b324](https://github.com/Sogni-AI/sogni-client/commit/183b324c0e1c74f27041c46e666771a95102061c))
* Avoid double initialization for WSCoordinator.ts ([1b7e973](https://github.com/Sogni-AI/sogni-client/commit/1b7e973cebd6b35667fa248656127b60125dd4f9))
* Better socket coordinator implementation. Handle socket disconnection properly ([2a1a922](https://github.com/Sogni-AI/sogni-client/commit/2a1a922a0dd41446c1dcf6ffeaccfe54556af5bb))
* Code cleanup ([7b482dd](https://github.com/Sogni-AI/sogni-client/commit/7b482dd5c0667b3ad57e0fec75811f8bf5a14bee))
* Comfy / Video jobs leverage jobETA for lastUpdate to ensure jobs do not have a client-side timeout prematurely ([db5e2a6](https://github.com/Sogni-AI/sogni-client/commit/db5e2a62256ccb0f704a50fdf7e1e0556e2aecaa))
* Connect socket if client tries to send the message ([b5fa7bc](https://github.com/Sogni-AI/sogni-client/commit/b5fa7bc9599f30ff575521e76d76d42f031769fc))
* Correct video frame calculation for WAN vs LTX-2 models ([9127498](https://github.com/Sogni-AI/sogni-client/commit/9127498935e68f352850871ed9f4115234df9e0d))
* Fix cost estimation call ([920981c](https://github.com/Sogni-AI/sogni-client/commit/920981c86a3b1217c8dc6437e0fcdc26f50fe4ec))
* fix for passing video s2v audioStart and audioDuration. Fix for broken animate-replace in examples due to default sam2 coordinates ([7b525cd](https://github.com/Sogni-AI/sogni-client/commit/7b525cd50d60ec8b3884db80ee39dca25e1aca97))
* Fix project estimation. Export supported samplers and schedulers list ([502d4d1](https://github.com/Sogni-AI/sogni-client/commit/502d4d19529883b5272466a122720f2c6fd01e2e))
* Fix TypeScript error ([30ff62a](https://github.com/Sogni-AI/sogni-client/commit/30ff62ad5ccb3624bf8a26b70f65b4c0daa9c6ff))
* Handle logout errors gracefully and log warnings for 401 responses ([ba9b2ac](https://github.com/Sogni-AI/sogni-client/commit/ba9b2acc990e684fb59d7ba17e23dc7a3bebadf4))
* Hide samplers that are not well tested ([0522bed](https://github.com/Sogni-AI/sogni-client/commit/0522bed6cfad5f8bc9c37d65c30b63b31aa0168a))
* Improve error logging for failed job result URL generation ([e69ae09](https://github.com/Sogni-AI/sogni-client/commit/e69ae0970fc995adcdf4625246eb029c45cb5ea4))
* Initialization bug ([42b4e26](https://github.com/Sogni-AI/sogni-client/commit/42b4e26dad8f634eb6c17d172081d6c3d03a3d41))
* Lora schema update, LTX-2 video new default props ([bf1593f](https://github.com/Sogni-AI/sogni-client/commit/bf1593fa6c819aef6565bc096ba55e166bb8cc52))
* make negativePrompt and stylePrompt optional ([5e422c3](https://github.com/Sogni-AI/sogni-client/commit/5e422c3d310df2f87edee3ad19df1ed57efff088))
* Make shared socket connection optional ([7ee2311](https://github.com/Sogni-AI/sogni-client/commit/7ee2311354071bbcc3087cad0a8c321cea28cd25))
* Move type definitions to dependencies from devDependencies ([95b5201](https://github.com/Sogni-AI/sogni-client/commit/95b520191593913bd0b74cd8cf41241eac16dd8e))
* Optimize lodash imports ([86479d0](https://github.com/Sogni-AI/sogni-client/commit/86479d0713bbb361811c98445b0c330cdc49bcc2))
* Pass error iin message ack ([7b73d87](https://github.com/Sogni-AI/sogni-client/commit/7b73d87fdd27634b75fe5aa0bbba43415d6e7dce))
* Prevent potential memory leak in Project.waitForCompletion ([010a1de](https://github.com/Sogni-AI/sogni-client/commit/010a1decd1f5168275c34f95ccdb7ca8092ac3e5))
* refactor Video controlnet schema to match existing image controlnet schema ([b9e01f5](https://github.com/Sogni-AI/sogni-client/commit/b9e01f5c21449259e47f45b16eb4f7e65fdf7c51))
* Replace frames with duration in project cost estimation ([b6c576e](https://github.com/Sogni-AI/sogni-client/commit/b6c576e70b66d2604441e1bd8e013fa435c0c099))
* res_multistep support in SupportedComfySamplers to fix support for z-image. /examples script enhancements ([332e7b1](https://github.com/Sogni-AI/sogni-client/commit/332e7b1280272e05c7d897de22edea61482f5b7c))
* Update docs ([d486f44](https://github.com/Sogni-AI/sogni-client/commit/d486f448f3d55098449ba676dd77148c6a7104c4))
* Update docs ([7f28fe7](https://github.com/Sogni-AI/sogni-client/commit/7f28fe7f651937f244a3b5f56a92aac5d3b637a5))
* update duration default to null for LLM tool call passthrough ([881f6ad](https://github.com/Sogni-AI/sogni-client/commit/881f6ad9254095937a12964d3554896c656b695c))
* Update lodash types to 4.17.23 ([336e382](https://github.com/Sogni-AI/sogni-client/commit/336e382d9f85aecfa69ae11e21b80758c8c08575))
* very long running video progress jobs aborting prematurely ([8860ae8](https://github.com/Sogni-AI/sogni-client/commit/8860ae87bfb8104a64585c3107f6d4da1c3b4615))
* videoStart release ([d9dd123](https://github.com/Sogni-AI/sogni-client/commit/d9dd1234c75e5166a94ef2aa7a705f6679c3d3ec))
* wan sample scripts for s2v and animate should all support custom prompts ([5a2dbf9](https://github.com/Sogni-AI/sogni-client/commit/5a2dbf963c8ff411dece0dec87b52117a0baea23))


### Features

* Add ability to query balance for Etherlink wallet ([60ef11b](https://github.com/Sogni-AI/sogni-client/commit/60ef11beec443837a044e24c11014bef8f804275))
* Add ACE-Step 1.5 audio generation documentation ([c02c80b](https://github.com/Sogni-AI/sogni-client/commit/c02c80be31067c6b929fea85bec1898cd26aff3a))
* add API key authentication support ([b7c1187](https://github.com/Sogni-AI/sogni-client/commit/b7c11879315e311afa6a668423de0e848e41c2fc))
* Add audio cost estimation API and image download content type support ([784ccca](https://github.com/Sogni-AI/sogni-client/commit/784ccca38c8b4031415ba18158dbdda53dbb0ed2))
* Add audio generation support and LTX-2 ia2v/a2v/v2v workflows ([7d1f2dc](https://github.com/Sogni-AI/sogni-client/commit/7d1f2dcd4cac6c8750b46d88f04fb87077d379a6))
* add ChatToolsApi with auto tool execution and think parameter ([2e79672](https://github.com/Sogni-AI/sogni-client/commit/2e79672c1596e022c84582ae5ae6805a3d7698ff))
* Add credential management system for video examples ([e7fc1ab](https://github.com/Sogni-AI/sogni-client/commit/e7fc1abf85d32995c64c48a5f861cb3f99a4793b))
* Add img2img support for Qwen Image 2512 models and improve workflows ([46324fd](https://github.com/Sogni-AI/sogni-client/commit/46324fde6043cd241bc41ee40e480a7064664575))
* add LLM model info, cost breakdown, and enhanced job state tracking to Chat API ([b27d743](https://github.com/Sogni-AI/sogni-client/commit/b27d74307a270724635f438d734e2663fafbe8b9))
* add LLM tool calling support with Sogni platform tools ([df9ceac](https://github.com/Sogni-AI/sogni-client/commit/df9ceac4f49c2ab7079e17198bdeb3b716e4f469))
* add LTX-2 video-to-video ControlNet workflow support ([2dc2169](https://github.com/Sogni-AI/sogni-client/commit/2dc2169190e2adfb94a452eecfe209105dba95dd))
* Add project and job ETA properties ([66024cc](https://github.com/Sogni-AI/sogni-client/commit/66024cc26dac51bbd45dc5b4d7e68c5963f8c178))
* Add rememberMe parameter for login and signup API to allow long lived cookie-based session ([e0c1395](https://github.com/Sogni-AI/sogni-client/commit/e0c13957c3ff8d548e40453f9c57d72390fdd9d7))
* Add support for token and cookie authentication with updated AuthManager and REST client enhancements ([a5a2bd2](https://github.com/Sogni-AI/sogni-client/commit/a5a2bd2f005ea298e07773f0954b99ea2c43bc5d))
* add support for up to 6 context images for Flux.2 Dev ([3096fe6](https://github.com/Sogni-AI/sogni-client/commit/3096fe62f155939e7a044a07f7696066e9f1e6d7))
* add support for up to 6 contextImage for flux.2 [dev], add example script starting-image option for z-image and image size cap to ~4mp for new image models ([57c902c](https://github.com/Sogni-AI/sogni-client/commit/57c902c1b5d29c702a13ce58759af21f5e815eb4))
* Add support for video duration options with validation and deprecate frames property ([fa11d79](https://github.com/Sogni-AI/sogni-client/commit/fa11d7905ef249a2e75a6d96c8a2bedda24005df))
* add trimEndFrame parameter for video stitching ([985d13b](https://github.com/Sogni-AI/sogni-client/commit/985d13bad9576b01388d1e58450cec8d585d9134))
* Add video project cost estimation ([33c7533](https://github.com/Sogni-AI/sogni-client/commit/33c7533b90bfe7c23c465b38867d184b00561112))
* Add VideoProjectParams optional teacacheThreshold support ([7a68d4c](https://github.com/Sogni-AI/sogni-client/commit/7a68d4ccc8db8fa1ed410452321468d434927bd1))
* Enhance video example scripts with improved UX ([6a70c26](https://github.com/Sogni-AI/sogni-client/commit/6a70c26e2b30b5be7bcae88171bbd3956bbe91af))
* ensure video model passed with and height are at least 480 ([d0156aa](https://github.com/Sogni-AI/sogni-client/commit/d0156aa84785f98c60ee09e7c733e62940eb0b9e))
* example script workflow enhancements ([94d14e4](https://github.com/Sogni-AI/sogni-client/commit/94d14e42a121976b1090fe797734f2f76e57da02))
* Expose array of projects that SogniClient instance is tracking currently ([38b6c0e](https://github.com/Sogni-AI/sogni-client/commit/38b6c0ec7ab3e6f621e42f9e512ede98f4b3a9da))
* Expose project cost in both Spark Points and Sogni tokens when estimating ([9d5f556](https://github.com/Sogni-AI/sogni-client/commit/9d5f556154013ae15e49e93e9941533e730502c5))
* final round of doc / example enhancements with new steps support for Wan video models ([95d5dfb](https://github.com/Sogni-AI/sogni-client/commit/95d5dfb61d5ed2878c04cd6cf7a0d75d9d0754e1))
* include credentials in REST API wrapper ([5ccdbab](https://github.com/Sogni-AI/sogni-client/commit/5ccdbabd66f9ad6fb1cb07682c3b8975ceb45fca))
* LTX-2 variable FPS 1-60 with improved UX flow ([8cf63fd](https://github.com/Sogni-AI/sogni-client/commit/8cf63fd790e7890baaeffb861e618c641bcaf7c7))
* Make logout synchronous. That is important for cookie auth ([5c39cd1](https://github.com/Sogni-AI/sogni-client/commit/5c39cd1589b25fe95eb77ace716f78d9933b303d))
* Official support for LLM Tool Calling & Sogni Platform Tools, doc updates ([c6614d3](https://github.com/Sogni-AI/sogni-client/commit/c6614d325fb6c126f14d81ccc7e71fe236b2a8b1))
* Refactor sampler and scheduler handling; remove legacy definitions and centralize validation ([29b0905](https://github.com/Sogni-AI/sogni-client/commit/29b09056ba578e577d557754bae05bbb1671af00))
* sam2Coordinates option for Animate Replace workflow ([9275249](https://github.com/Sogni-AI/sogni-client/commit/9275249370fe1bb34732dece0e2c814c35d56dcf))
* Support Etherlink ([57eaee3](https://github.com/Sogni-AI/sogni-client/commit/57eaee39c18efd26732f9ce735a42b414bf34e87))
* Support Qwen, Z Image and Flux 2 models ([fd3acb7](https://github.com/Sogni-AI/sogni-client/commit/fd3acb7bdce5d7c81750e58fb79d14cf4f5f0b2f))
* Update schedulers and samplers options. ([7971cdc](https://github.com/Sogni-AI/sogni-client/commit/7971cdc7b1114840196fdada5adbf22cf867053e))
* Video support added ([e00e1e7](https://github.com/Sogni-AI/sogni-client/commit/e00e1e7879962047a6950013d53aa83748a66021))
* When using cookies auth in browser environment allow sharing one socket connection between multiple tabs ([794d6e1](https://github.com/Sogni-AI/sogni-client/commit/794d6e18d960c8758094f09b2bc516b8b08175d0))


### BREAKING CHANGES

* Account balance data format changed, instead of `unclaimed`, now it will be `relaxedUnclaimed` and `fastUnclaimed`
* Enums and type definitions for sampler and scheduler params are removed

Now scheduler and sampler params are strings. `const modelOptions = await sogni.projects.getModelOptions(modelId)` can be used to pull options for each model.
* `SupportedSamplers` and `SupportedSchedulers` removed
`SupportedSamplers` and `SupportedSchedulers` are replaced with `SupportedComfySchedulers`, `SupportedComfySamplers`, `SupportedForgeSchedulers`, `SupportedForgeSamplers`

* fix: Prettier formatting
* Project creation parameters changed
- `type` is required when calling `sogni.projects.create(params)`, valid values are `image` and `video`. See code examples below.
- `numberOfImages` renamed to `numberOfMedia`
- `hasResultImage` in `Job` class is now `hasResultMedia`
- `Job` and `Project` classes now have `type` property  that can be `image` or `video`
* `scheduler` and `timeStepSpacing` options renamed

 - `scheduler` option renamed to `sampler`
 - `timeStepSpacing` is now `scheduler`
 - Options are now referenced by short aliases
* Various changes in ApiClient, AuthManager and CurrentAccount.

Most notable:
1. `client.apiClient.authenticate` replaced with `client.setTokens`
2. Added `client.checkAuth` to check if client is authenticated when using cookie authentication
3. Added `authType` to `SogniClient.createInstance` to switch between token and cookie authentication
4. Removed `token` and `refreshToken` keys from `client.account.currentAccount`
5. Added `email` to `client.account.currentAccount`
6. Added `client.account.me()` method to refresh current account data

# [4.0.0-alpha.74](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.73...v4.0.0-alpha.74) (2026-03-02)


### Bug Fixes

* Update docs ([e12a18b](https://github.com/Sogni-AI/sogni-client/commit/e12a18bf6c9353010be0c28132cd639d8bebb257))

# [4.0.0-alpha.73](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.72...v4.0.0-alpha.73) (2026-03-02)


### Bug Fixes

* update duration default to null for LLM tool call passthrough ([881f6ad](https://github.com/Sogni-AI/sogni-client/commit/881f6ad9254095937a12964d3554896c656b695c))

# [4.0.0-alpha.72](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.71...v4.0.0-alpha.72) (2026-03-02)


### Features

* add ChatToolsApi with auto tool execution and think parameter ([2e79672](https://github.com/Sogni-AI/sogni-client/commit/2e79672c1596e022c84582ae5ae6805a3d7698ff))

# [4.0.0-alpha.71](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.70...v4.0.0-alpha.71) (2026-02-27)


### Features

* Official support for LLM Tool Calling & Sogni Platform Tools, doc updates ([c6614d3](https://github.com/Sogni-AI/sogni-client/commit/c6614d325fb6c126f14d81ccc7e71fe236b2a8b1))

# [4.0.0-alpha.70](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.69...v4.0.0-alpha.70) (2026-02-27)


### Features

* add LLM tool calling support with Sogni platform tools ([df9ceac](https://github.com/Sogni-AI/sogni-client/commit/df9ceac4f49c2ab7079e17198bdeb3b716e4f469))

# [4.0.0-alpha.69](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.68...v4.0.0-alpha.69) (2026-02-26)


### Features

* add LLM model info, cost breakdown, and enhanced job state tracking to Chat API ([b27d743](https://github.com/Sogni-AI/sogni-client/commit/b27d74307a270724635f438d734e2663fafbe8b9))

# [4.0.0-alpha.68](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.67...v4.0.0-alpha.68) (2026-02-24)


### Bug Fixes

* add cost estimation, tokenType billing, and worker tracking to Chat API ([8c1059e](https://github.com/Sogni-AI/sogni-client/commit/8c1059ee2bb43505d1e77abc3bccdce73910cb38))

# [4.0.0-alpha.67](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.66...v4.0.0-alpha.67) (2026-02-24)


### Features

* add API key authentication support ([b7c1187](https://github.com/Sogni-AI/sogni-client/commit/b7c11879315e311afa6a668423de0e848e41c2fc))

# [4.0.0-alpha.66](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.65...v4.0.0-alpha.66) (2026-02-20)


### Bug Fixes

* Allow 20 seconds duration videos for LTX-2 ([d7ad669](https://github.com/Sogni-AI/sogni-client/commit/d7ad669fd56c0f64f9a8f2a0fa4b4dbe5c4a9683))

# [4.0.0-alpha.65](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.64...v4.0.0-alpha.65) (2026-02-17)


### Bug Fixes

* Add `AudioProjectParams` to exports in `index.ts` ([bdbbca7](https://github.com/Sogni-AI/sogni-client/commit/bdbbca7dfe5dde5dd3e379a8209db1b1c41eaaa4))

# [4.0.0-alpha.64](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.63...v4.0.0-alpha.64) (2026-02-17)


### Features

* Add ACE-Step 1.5 audio generation documentation ([c02c80b](https://github.com/Sogni-AI/sogni-client/commit/c02c80be31067c6b929fea85bec1898cd26aff3a))

# [4.0.0-alpha.63](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.62...v4.0.0-alpha.63) (2026-02-16)


### Features

* Add audio cost estimation API and image download content type support ([784ccca](https://github.com/Sogni-AI/sogni-client/commit/784ccca38c8b4031415ba18158dbdda53dbb0ed2))
* Add audio generation support and LTX-2 ia2v/a2v/v2v workflows ([7d1f2dc](https://github.com/Sogni-AI/sogni-client/commit/7d1f2dcd4cac6c8750b46d88f04fb87077d379a6))

# [4.0.0-alpha.62](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.61...v4.0.0-alpha.62) (2026-02-12)


### Features

* sam2Coordinates option for Animate Replace workflow ([9275249](https://github.com/Sogni-AI/sogni-client/commit/9275249370fe1bb34732dece0e2c814c35d56dcf))

# [4.0.0-alpha.61](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.60...v4.0.0-alpha.61) (2026-02-03)


### Bug Fixes

* Correct video frame calculation for WAN vs LTX-2 models ([9127498](https://github.com/Sogni-AI/sogni-client/commit/9127498935e68f352850871ed9f4115234df9e0d))

# [4.0.0-alpha.60](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.59...v4.0.0-alpha.60) (2026-02-02)


### Bug Fixes

* Update lodash types to 4.17.23 ([336e382](https://github.com/Sogni-AI/sogni-client/commit/336e382d9f85aecfa69ae11e21b80758c8c08575))

# [4.0.0-alpha.59](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.58...v4.0.0-alpha.59) (2026-02-02)


### Bug Fixes

* Optimize lodash imports ([86479d0](https://github.com/Sogni-AI/sogni-client/commit/86479d0713bbb361811c98445b0c330cdc49bcc2))

# [4.0.0-alpha.58](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.57...v4.0.0-alpha.58) (2026-01-29)


### Bug Fixes

* refactor Video controlnet schema to match existing image controlnet schema ([b9e01f5](https://github.com/Sogni-AI/sogni-client/commit/b9e01f5c21449259e47f45b16eb4f7e65fdf7c51))

# [4.0.0-alpha.57](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.56...v4.0.0-alpha.57) (2026-01-28)


### Bug Fixes

* allow optional referenceImage for v2v pose control ([183b324](https://github.com/Sogni-AI/sogni-client/commit/183b324c0e1c74f27041c46e666771a95102061c))

# [4.0.0-alpha.56](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.55...v4.0.0-alpha.56) (2026-01-28)


### Features

* add LTX-2 video-to-video ControlNet workflow support ([2dc2169](https://github.com/Sogni-AI/sogni-client/commit/2dc2169190e2adfb94a452eecfe209105dba95dd))

# [4.0.0-alpha.55](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.54...v4.0.0-alpha.55) (2026-01-27)


### Features

* LTX-2 variable FPS 1-60 with improved UX flow ([8cf63fd](https://github.com/Sogni-AI/sogni-client/commit/8cf63fd790e7890baaeffb861e618c641bcaf7c7))

# [4.0.0-alpha.54](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.53...v4.0.0-alpha.54) (2026-01-26)


### Bug Fixes

* make negativePrompt and stylePrompt optional ([5e422c3](https://github.com/Sogni-AI/sogni-client/commit/5e422c3d310df2f87edee3ad19df1ed57efff088))


### Features

* add trimEndFrame parameter for video stitching ([985d13b](https://github.com/Sogni-AI/sogni-client/commit/985d13bad9576b01388d1e58450cec8d585d9134))

# [4.0.0-alpha.53](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.52...v4.0.0-alpha.53) (2026-01-25)


### Features

* Support Etherlink ([57eaee3](https://github.com/Sogni-AI/sogni-client/commit/57eaee39c18efd26732f9ce735a42b414bf34e87))


### BREAKING CHANGES

* Account balance data format changed, instead of `unclaimed`, now it will be `relaxedUnclaimed` and `fastUnclaimed`

# [4.0.0-alpha.52](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.51...v4.0.0-alpha.52) (2026-01-22)


### Bug Fixes

* Lora schema update, LTX-2 video new default props ([bf1593f](https://github.com/Sogni-AI/sogni-client/commit/bf1593fa6c819aef6565bc096ba55e166bb8cc52))

# [4.0.0-alpha.51](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.50...v4.0.0-alpha.51) (2026-01-20)


### Bug Fixes

* Add LTX-2 video model detection support ([7a312d5](https://github.com/Sogni-AI/sogni-client/commit/7a312d560f4169c2593719cefb4b4abf0878bf9b))


### Features

* Add img2img support for Qwen Image 2512 models and improve workflows ([46324fd](https://github.com/Sogni-AI/sogni-client/commit/46324fde6043cd241bc41ee40e480a7064664575))

# [4.0.0-alpha.50](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.49...v4.0.0-alpha.50) (2026-01-16)


### Bug Fixes

* Handle logout errors gracefully and log warnings for 401 responses ([ba9b2ac](https://github.com/Sogni-AI/sogni-client/commit/ba9b2acc990e684fb59d7ba17e23dc7a3bebadf4))

# [4.0.0-alpha.49](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.48...v4.0.0-alpha.49) (2026-01-12)


### Bug Fixes

* Improve error logging for failed job result URL generation ([e69ae09](https://github.com/Sogni-AI/sogni-client/commit/e69ae0970fc995adcdf4625246eb029c45cb5ea4))

# [4.0.0-alpha.48](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.47...v4.0.0-alpha.48) (2026-01-12)


### Bug Fixes

* Add 'Discrete Flow Sampler (SD3)' to sampler alias ([460b3c2](https://github.com/Sogni-AI/sogni-client/commit/460b3c21c516b1f395041ff588f06f793480cdb1))

# [4.0.0-alpha.47](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.46...v4.0.0-alpha.47) (2026-01-10)


### Features

* add support for up to 6 context images for Flux.2 Dev ([3096fe6](https://github.com/Sogni-AI/sogni-client/commit/3096fe62f155939e7a044a07f7696066e9f1e6d7))

# [4.0.0-alpha.46](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.45...v4.0.0-alpha.46) (2026-01-09)


### Features

* Refactor sampler and scheduler handling; remove legacy definitions and centralize validation ([29b0905](https://github.com/Sogni-AI/sogni-client/commit/29b09056ba578e577d557754bae05bbb1671af00))


### BREAKING CHANGES

* Enums and type definitions for sampler and scheduler params are removed

Now scheduler and sampler params are strings. `const modelOptions = await sogni.projects.getModelOptions(modelId)` can be used to pull options for each model.

# [4.0.0-alpha.45](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.44...v4.0.0-alpha.45) (2026-01-09)


### Features

* add support for up to 6 contextImage for flux.2 [dev], add example script starting-image option for z-image and image size cap to ~4mp for new image models ([57c902c](https://github.com/Sogni-AI/sogni-client/commit/57c902c1b5d29c702a13ce58759af21f5e815eb4))

# [4.0.0-alpha.44](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.43...v4.0.0-alpha.44) (2026-01-08)


### Bug Fixes

* videoStart release ([d9dd123](https://github.com/Sogni-AI/sogni-client/commit/d9dd1234c75e5166a94ef2aa7a705f6679c3d3ec))

# [4.0.0-alpha.43](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.42...v4.0.0-alpha.43) (2026-01-07)


### Bug Fixes

* very long running video progress jobs aborting prematurely ([8860ae8](https://github.com/Sogni-AI/sogni-client/commit/8860ae87bfb8104a64585c3107f6d4da1c3b4615))

# [4.0.0-alpha.42](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.41...v4.0.0-alpha.42) (2026-01-07)


### Bug Fixes

* fix for passing video s2v audioStart and audioDuration. Fix for broken animate-replace in examples due to default sam2 coordinates ([7b525cd](https://github.com/Sogni-AI/sogni-client/commit/7b525cd50d60ec8b3884db80ee39dca25e1aca97))

# [4.0.0-alpha.41](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.40...v4.0.0-alpha.41) (2026-01-06)


### Features

* example script workflow enhancements ([94d14e4](https://github.com/Sogni-AI/sogni-client/commit/94d14e42a121976b1090fe797734f2f76e57da02))

# [4.0.0-alpha.40](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.39...v4.0.0-alpha.40) (2026-01-06)


### Bug Fixes

* res_multistep support in SupportedComfySamplers to fix support for z-image. /examples script enhancements ([332e7b1](https://github.com/Sogni-AI/sogni-client/commit/332e7b1280272e05c7d897de22edea61482f5b7c))

# [4.0.0-alpha.39](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.38...v4.0.0-alpha.39) (2026-01-05)


### Bug Fixes

* Add ForgeSampler, ComfySampler, ForgeScheduler, and ComfyScheduler to exports ([ad24b32](https://github.com/Sogni-AI/sogni-client/commit/ad24b326904f7ad67f43c34a0b758ce64e84a8f1))

# [4.0.0-alpha.38](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.37...v4.0.0-alpha.38) (2026-01-05)


### Features

* Support Qwen, Z Image and Flux 2 models ([fd3acb7](https://github.com/Sogni-AI/sogni-client/commit/fd3acb7bdce5d7c81750e58fb79d14cf4f5f0b2f))


### BREAKING CHANGES

* `SupportedSamplers` and `SupportedSchedulers` removed
`SupportedSamplers` and `SupportedSchedulers` are replaced with `SupportedComfySchedulers`, `SupportedComfySamplers`, `SupportedForgeSchedulers`, `SupportedForgeSamplers`

* fix: Prettier formatting

# [4.0.0-alpha.37](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.36...v4.0.0-alpha.37) (2026-01-05)


### Bug Fixes

* Replace frames with duration in project cost estimation ([b6c576e](https://github.com/Sogni-AI/sogni-client/commit/b6c576e70b66d2604441e1bd8e013fa435c0c099))

# [4.0.0-alpha.36](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.35...v4.0.0-alpha.36) (2026-01-05)


### Features

* Add support for video duration options with validation and deprecate frames property ([fa11d79](https://github.com/Sogni-AI/sogni-client/commit/fa11d7905ef249a2e75a6d96c8a2bedda24005df))

# [4.0.0-alpha.35](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.34...v4.0.0-alpha.35) (2025-12-31)


### Bug Fixes

* allow i2v workflow to use either referenceImage or referenceImageEnd ([b9f08ef](https://github.com/Sogni-AI/sogni-client/commit/b9f08efa91e92f58280b923c5815c9b6645c5452))

# [4.0.0-alpha.34](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.33...v4.0.0-alpha.34) (2025-12-30)


### Features

* Add VideoProjectParams optional teacacheThreshold support ([7a68d4c](https://github.com/Sogni-AI/sogni-client/commit/7a68d4ccc8db8fa1ed410452321468d434927bd1))

# [4.0.0-alpha.33](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.32...v4.0.0-alpha.33) (2025-12-19)


### Bug Fixes

* Add numberOfMedia parameter to video project estimation request ([b762e61](https://github.com/Sogni-AI/sogni-client/commit/b762e6130c94a1aa192047c9b14f54dc1acb0191))

# [4.0.0-alpha.32](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.31...v4.0.0-alpha.32) (2025-12-18)


### Bug Fixes

* Prevent potential memory leak in Project.waitForCompletion ([010a1de](https://github.com/Sogni-AI/sogni-client/commit/010a1decd1f5168275c34f95ccdb7ca8092ac3e5))

# [4.0.0-alpha.31](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.30...v4.0.0-alpha.31) (2025-12-17)


### Features

* Add project and job ETA properties ([66024cc](https://github.com/Sogni-AI/sogni-client/commit/66024cc26dac51bbd45dc5b4d7e68c5963f8c178))

# [4.0.0-alpha.30](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.29...v4.0.0-alpha.30) (2025-12-17)


### Features

* Add video project cost estimation ([33c7533](https://github.com/Sogni-AI/sogni-client/commit/33c7533b90bfe7c23c465b38867d184b00561112))

# [4.0.0-alpha.29](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.28...v4.0.0-alpha.29) (2025-12-16)


### Bug Fixes

* wan sample scripts for s2v and animate should all support custom prompts ([5a2dbf9](https://github.com/Sogni-AI/sogni-client/commit/5a2dbf963c8ff411dece0dec87b52117a0baea23))

# [4.0.0-alpha.28](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.27...v4.0.0-alpha.28) (2025-12-15)


### Features

* Expose array of projects that SogniClient instance is tracking currently ([38b6c0e](https://github.com/Sogni-AI/sogni-client/commit/38b6c0ec7ab3e6f621e42f9e512ede98f4b3a9da))

# [4.0.0-alpha.27](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.26...v4.0.0-alpha.27) (2025-12-12)


### Features

* Add ability to query balance for Etherlink wallet ([60ef11b](https://github.com/Sogni-AI/sogni-client/commit/60ef11beec443837a044e24c11014bef8f804275))

# [4.0.0-alpha.26](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.25...v4.0.0-alpha.26) (2025-12-12)


### Bug Fixes

* Comfy / Video jobs leverage jobETA for lastUpdate to ensure jobs do not have a client-side timeout prematurely ([db5e2a6](https://github.com/Sogni-AI/sogni-client/commit/db5e2a62256ccb0f704a50fdf7e1e0556e2aecaa))


### Features

* ensure video model passed with and height are at least 480 ([d0156aa](https://github.com/Sogni-AI/sogni-client/commit/d0156aa84785f98c60ee09e7c733e62940eb0b9e))

# [4.0.0-alpha.25](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.24...v4.0.0-alpha.25) (2025-12-11)


### Bug Fixes

* Add sample parameters for Flux ([8e25924](https://github.com/Sogni-AI/sogni-client/commit/8e25924476a1faf1ac432a6490b4d52ac0cf4898))

# [4.0.0-alpha.24](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.23...v4.0.0-alpha.24) (2025-12-11)


### Features

* final round of doc / example enhancements with new steps support for Wan video models ([95d5dfb](https://github.com/Sogni-AI/sogni-client/commit/95d5dfb61d5ed2878c04cd6cf7a0d75d9d0754e1))

# [4.0.0-alpha.23](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.22...v4.0.0-alpha.23) (2025-12-10)


### Features

* Add credential management system for video examples ([e7fc1ab](https://github.com/Sogni-AI/sogni-client/commit/e7fc1abf85d32995c64c48a5f861cb3f99a4793b))
* Enhance video example scripts with improved UX ([6a70c26](https://github.com/Sogni-AI/sogni-client/commit/6a70c26e2b30b5be7bcae88171bbd3956bbe91af))

# [4.0.0-alpha.22](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.21...v4.0.0-alpha.22) (2025-12-10)


### Features

* Video support added with Wan 2.2 14B FP8 models supporting five workflows: text-to-video (t2v), image-to-video (i2v), sound-to-video (s2v), animate-move, and animate-replace ([e00e1e7](https://github.com/Sogni-AI/sogni-client/commit/e00e1e7879962047a6950013d53aa83748a66021))


### BREAKING CHANGES

* Project creation parameters changed
- `type` is required when calling `sogni.projects.create(params)`, valid values are `image` and `video`. See code examples below.
- `numberOfImages` renamed to `numberOfMedia`
- `hasResultImage` in `Job` class is now `hasResultMedia`
- `Job` and `Project` classes now have `type` property  that can be `image` or `video`

# [4.0.0-alpha.21](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.20...v4.0.0-alpha.21) (2025-12-04)


### Bug Fixes

* Fix TypeScript error ([30ff62a](https://github.com/Sogni-AI/sogni-client/commit/30ff62ad5ccb3624bf8a26b70f65b4c0daa9c6ff))

# [4.0.0-alpha.20](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.19...v4.0.0-alpha.20) (2025-12-04)


### Bug Fixes

* Better socket coordinator implementation. Handle socket disconnection properly ([2a1a922](https://github.com/Sogni-AI/sogni-client/commit/2a1a922a0dd41446c1dcf6ffeaccfe54556af5bb))

# [4.0.0-alpha.19](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.18...v4.0.0-alpha.19) (2025-12-03)


### Bug Fixes

* Connect socket if client tries to send the message ([b5fa7bc](https://github.com/Sogni-AI/sogni-client/commit/b5fa7bc9599f30ff575521e76d76d42f031769fc))

# [4.0.0-alpha.18](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.17...v4.0.0-alpha.18) (2025-12-02)


### Bug Fixes

* Pass error iin message ack ([7b73d87](https://github.com/Sogni-AI/sogni-client/commit/7b73d87fdd27634b75fe5aa0bbba43415d6e7dce))

# [4.0.0-alpha.17](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.16...v4.0.0-alpha.17) (2025-12-02)


### Bug Fixes

* Initialization bug ([42b4e26](https://github.com/Sogni-AI/sogni-client/commit/42b4e26dad8f634eb6c17d172081d6c3d03a3d41))

# [4.0.0-alpha.16](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.15...v4.0.0-alpha.16) (2025-12-02)


### Bug Fixes

* Make shared socket connection optional ([7ee2311](https://github.com/Sogni-AI/sogni-client/commit/7ee2311354071bbcc3087cad0a8c321cea28cd25))

# [4.0.0-alpha.15](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.14...v4.0.0-alpha.15) (2025-12-02)


### Bug Fixes

* Avoid double initialization for WSCoordinator.ts ([1b7e973](https://github.com/Sogni-AI/sogni-client/commit/1b7e973cebd6b35667fa248656127b60125dd4f9))

# [4.0.0-alpha.14](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.13...v4.0.0-alpha.14) (2025-12-01)


### Bug Fixes

* Move type definitions to dependencies from devDependencies ([95b5201](https://github.com/Sogni-AI/sogni-client/commit/95b520191593913bd0b74cd8cf41241eac16dd8e))

# [4.0.0-alpha.13](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.12...v4.0.0-alpha.13) (2025-12-01)


### Features

* When using cookies auth in browser environment allow sharing one socket connection between multiple tabs ([794d6e1](https://github.com/Sogni-AI/sogni-client/commit/794d6e18d960c8758094f09b2bc516b8b08175d0))

# [4.0.0-alpha.12](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.11...v4.0.0-alpha.12) (2025-10-30)


### Features

* Expose project cost in both Spark Points and Sogni tokens when estimating ([9d5f556](https://github.com/Sogni-AI/sogni-client/commit/9d5f556154013ae15e49e93e9941533e730502c5))

# [4.0.0-alpha.11](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.10...v4.0.0-alpha.11) (2025-10-23)


### Bug Fixes

* Accept raw samplers and schedulers for backward compatibility ([8c04552](https://github.com/Sogni-AI/sogni-client/commit/8c04552667fe054e9a330a3aab8fd776060a0ed6))

# [4.0.0-alpha.10](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.9...v4.0.0-alpha.10) (2025-10-21)


### Bug Fixes

* Fix project estimation. Export supported samplers and schedulers list ([502d4d1](https://github.com/Sogni-AI/sogni-client/commit/502d4d19529883b5272466a122720f2c6fd01e2e))

# [4.0.0-alpha.9](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.8...v4.0.0-alpha.9) (2025-10-17)


### Bug Fixes

* Hide samplers that are not well tested ([0522bed](https://github.com/Sogni-AI/sogni-client/commit/0522bed6cfad5f8bc9c37d65c30b63b31aa0168a))

# [4.0.0-alpha.8](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.7...v4.0.0-alpha.8) (2025-10-17)


### Bug Fixes

* Fix cost estimation call ([920981c](https://github.com/Sogni-AI/sogni-client/commit/920981c86a3b1217c8dc6437e0fcdc26f50fe4ec))

# [4.0.0-alpha.7](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.6...v4.0.0-alpha.7) (2025-10-17)


### Bug Fixes

* Update docs ([d486f44](https://github.com/Sogni-AI/sogni-client/commit/d486f448f3d55098449ba676dd77148c6a7104c4))

# [4.0.0-alpha.6](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.5...v4.0.0-alpha.6) (2025-10-17)


### Bug Fixes

* Update docs ([7f28fe7](https://github.com/Sogni-AI/sogni-client/commit/7f28fe7f651937f244a3b5f56a92aac5d3b637a5))

# [4.0.0-alpha.5](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.4...v4.0.0-alpha.5) (2025-10-17)


### Bug Fixes

* Code cleanup ([7b482dd](https://github.com/Sogni-AI/sogni-client/commit/7b482dd5c0667b3ad57e0fec75811f8bf5a14bee))

# [4.0.0-alpha.4](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.3...v4.0.0-alpha.4) (2025-10-17)


### Features

* Update schedulers and samplers options. ([7971cdc](https://github.com/Sogni-AI/sogni-client/commit/7971cdc7b1114840196fdada5adbf22cf867053e))


### BREAKING CHANGES

* `scheduler` and `timeStepSpacing` options renamed

 - `scheduler` option renamed to `sampler`
 - `timeStepSpacing` is now `scheduler`
 - Options are now referenced by short aliases

# [4.0.0-alpha.3](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.2...v4.0.0-alpha.3) (2025-10-02)


### Features

* Add rememberMe parameter for login and signup API to allow long lived cookie-based session ([e0c1395](https://github.com/Sogni-AI/sogni-client/commit/e0c13957c3ff8d548e40453f9c57d72390fdd9d7))

# [4.0.0-alpha.2](https://github.com/Sogni-AI/sogni-client/compare/v4.0.0-alpha.1...v4.0.0-alpha.2) (2025-09-30)


### Features

* Make logout synchronous. That is important for cookie auth ([5c39cd1](https://github.com/Sogni-AI/sogni-client/commit/5c39cd1589b25fe95eb77ace716f78d9933b303d))

# [4.0.0-alpha.1](https://github.com/Sogni-AI/sogni-client/compare/v3.4.0-alpha.1...v4.0.0-alpha.1) (2025-09-30)


### Features

* Add support for token and cookie authentication with updated AuthManager and REST client enhancements ([a5a2bd2](https://github.com/Sogni-AI/sogni-client/commit/a5a2bd2f005ea298e07773f0954b99ea2c43bc5d))


### BREAKING CHANGES

* Various changes in ApiClient, AuthManager and CurrentAccount.

Most notable:
1. `client.apiClient.authenticate` replaced with `client.setTokens`
2. Added `client.checkAuth` to check if client is authenticated when using cookie authentication
3. Added `authType` to `SogniClient.createInstance` to switch between token and cookie authentication
4. Removed `token` and `refreshToken` keys from `client.account.currentAccount`
5. Added `email` to `client.account.currentAccount`
6. Added `client.account.me()` method to refresh current account data

# [3.4.0-alpha.1](https://github.com/Sogni-AI/sogni-client/compare/v3.3.0...v3.4.0-alpha.1) (2025-09-15)


### Features

* include credentials in REST API wrapper ([5ccdbab](https://github.com/Sogni-AI/sogni-client/commit/5ccdbabd66f9ad6fb1cb07682c3b8975ceb45fca))

## [3.3.1](https://github.com/Sogni-AI/sogni-client/compare/v3.3.0...v3.3.1) (2025-10-09)


### Bug Fixes

* Update docs ([e12a18b](https://github.com/Sogni-AI/sogni-client/commit/e12a18bf6c9353010be0c28132cd639d8bebb257))

# [3.3.0](https://github.com/Sogni-AI/sogni-client/compare/v3.2.0...v3.3.0) (2025-08-26)


### Features

* Add context image support for Flux Kontext ([667c445](https://github.com/Sogni-AI/sogni-client/commit/667c44539288f78b01c7d15ff2a88bbd1f81b7bc))

# [3.2.0](https://github.com/Sogni-AI/sogni-client/compare/v3.1.1...v3.2.0) (2025-08-26)


### Features

* Expose new project option  png or jpg ([e3c1c8d](https://github.com/Sogni-AI/sogni-client/commit/e3c1c8d851779a8006e5b8e7023212bd65950297))

## [3.1.1](https://github.com/Sogni-AI/sogni-client/compare/v3.1.0...v3.1.1) (2025-08-14)


### Bug Fixes

* Add new schedulers and time step spacing values ([fe5e79e](https://github.com/Sogni-AI/sogni-client/commit/fe5e79eff117c9bfc4b9ef0afdaf4eb9eb759755))

# [3.1.0](https://github.com/Sogni-AI/sogni-client/compare/v3.0.1...v3.1.0) (2025-08-07)


### Features

* Expose `premiumCredit` Spark amount in account balance ([57e568c](https://github.com/Sogni-AI/sogni-client/commit/57e568cdff0bb29ce61489dab6280f735f497bb8))

## [3.0.1](https://github.com/Sogni-AI/sogni-client/compare/v3.0.0...v3.0.1) (2025-07-15)


### Bug Fixes

* Bring back package-lock.json ([28d21e1](https://github.com/Sogni-AI/sogni-client/commit/28d21e192c15fca5b76254572d6fcbd1e8140b29))
* Update README.md ([3348834](https://github.com/Sogni-AI/sogni-client/commit/3348834163d438ce99c3dfa9d466649544e9b777))

# [3.0.0](https://github.com/Sogni-AI/sogni-client/compare/v2.0.4...v3.0.0) (2025-07-15)


### Bug Fixes

* Copy size preset when enhancing image ([06ab629](https://github.com/Sogni-AI/sogni-client/commit/06ab629a9b10377c87406817d1e72a0cd35bd025))
* Discard enhancement project before starting new one ([4293b2b](https://github.com/Sogni-AI/sogni-client/commit/4293b2b535ed8cfe76ce307de71c99bec799bd79))
* Do not mark project as completed if not all jobs started yet ([812e5ac](https://github.com/Sogni-AI/sogni-client/commit/812e5accd8605a6a742beb16a53bca2be50b9a81))
* Fix job.getResultUrl() bug ([ea90083](https://github.com/Sogni-AI/sogni-client/commit/ea900831cd578c5962236b70564cab0da4f2f7a8))
* Fix project sync attempt counter ([b112c06](https://github.com/Sogni-AI/sogni-client/commit/b112c064b443186b1992a80da5612af001919107))
* Pass tokenType to jobRequest message. Make tokenType optional for project estimation ([9550d76](https://github.com/Sogni-AI/sogni-client/commit/9550d76ee3d40fb4321a157d0a5feb0fb680f183))
* Prevent job progress going down ([5cf69d3](https://github.com/Sogni-AI/sogni-client/commit/5cf69d375d3a284964ba423c4287d592538cd273))
* Set scheduler and timeStepSpacing to null by default ([ccc1fc8](https://github.com/Sogni-AI/sogni-client/commit/ccc1fc842b408f905fd786807be5b5df8895690b))
* Update typings to indicate that `unclaimed` field may be absent from balance ([a661e17](https://github.com/Sogni-AI/sogni-client/commit/a661e17f549c3a51003557acb5e3ee5e34877f9d))


### Features

* Add `provider` parameter to `client.account.transactionHistory` ([9de208a](https://github.com/Sogni-AI/sogni-client/commit/9de208aa478d745a0706d8960e033e4cc9e25d35))
* Add basic ControlNet support ([220991d](https://github.com/Sogni-AI/sogni-client/commit/220991db5b16740b159d2cb0c3e746141fa4906f))
* Add job.getResultUrl() method to retrieve fresh download URL for a job ([82ce8d3](https://github.com/Sogni-AI/sogni-client/commit/82ce8d3cc9681800616185aac50e8f2102314ed4))
* Add new leaderboard types ([d6d3fb8](https://github.com/Sogni-AI/sogni-client/commit/d6d3fb8a7c5a84ff089d6b51bc448da26821174a))
* Add prompt and style overrides for image enhancer ([35cd4a0](https://github.com/Sogni-AI/sogni-client/commit/35cd4a017361f919d42a2568fff6e2e7b4367949))
* Add support for `authenticated` socket event ([bc3d345](https://github.com/Sogni-AI/sogni-client/commit/bc3d3451e7640eb15f1368144bbc112298f640fa))
* add support for receiving positivePrompt, negativePrompt, and jobIndex from jobInitiating and jobStarted events, these are useful for dynamic prompt result mapping ([d9873fa](https://github.com/Sogni-AI/sogni-client/commit/d9873fad77709afb72a02eb52ee5fd95e72244be))
* Add support for toast message events ([2b032a8](https://github.com/Sogni-AI/sogni-client/commit/2b032a83b3c28798a4df692c1cb6f090915191a6))
* add TokenType export and update LIB_VERSION from package.json ([f6110b5](https://github.com/Sogni-AI/sogni-client/commit/f6110b521715a076a7abb3010c68fbde8ea64b71))
* add tokenType to estimateCost and estimateEnhancementCost methods ([1c97258](https://github.com/Sogni-AI/sogni-client/commit/1c97258facb2ddd687361a5172d5318329a70c43))
* add tokenType to transaction list ([ee5951e](https://github.com/Sogni-AI/sogni-client/commit/ee5951ef9014ec6eed6a5b52acb5b8b1c5d1227d))
* Add turnstile token parameter to claimReward ([a96f5e2](https://github.com/Sogni-AI/sogni-client/commit/a96f5e2b22fd879a717aae1c3fe6f60ad675d031))
* Allow insecure socket connections ([5da2b0a](https://github.com/Sogni-AI/sogni-client/commit/5da2b0abb57e0e8ab7c7c5de449ea7a04183b753))
* Allow passing string to `account.deposit` and `account.withdraw` ([c9397f1](https://github.com/Sogni-AI/sogni-client/commit/c9397f1436b7c198ba4be860414815c6fc637bf6))
* Allow setting token type for image enhancement ([7420274](https://github.com/Sogni-AI/sogni-client/commit/7420274caf852b078d47e008b6065da70a456714))
* Bump PROTOCOL_VERSION ([6e5f6b9](https://github.com/Sogni-AI/sogni-client/commit/6e5f6b91870fbd557ce235d0508216c1b4e93cad))
* Cloudflare Turnstile token is required during signup ([768b9c8](https://github.com/Sogni-AI/sogni-client/commit/768b9c8a46f05f7b196976d3a7aa8a1e512ca172))
* Decouple fetching balance from the refresh method ([a7d4f62](https://github.com/Sogni-AI/sogni-client/commit/a7d4f625fc29831fdd72fda65af622d303ef1d32))
* Default client to mainnet ([5f9e44f](https://github.com/Sogni-AI/sogni-client/commit/5f9e44f462cd1b6f5bddc30e523567fa8b671736))
* Default rewards provider to `base`, add provider param to queried rewards ([d84dcff](https://github.com/Sogni-AI/sogni-client/commit/d84dcff1d3e01b7154e62724d078cfd158d12317))
* emit jobStarted, jobCompleted, and jobFailed events for better job tracking ([0e3bb33](https://github.com/Sogni-AI/sogni-client/commit/0e3bb33703868a3491edfac2c9f08325db0eb278))
* Expose getNonce method as public ([694c041](https://github.com/Sogni-AI/sogni-client/commit/694c041431b99c4bae2d5dc8f22d327fed45771d))
* Expose option to disable socket connection (Experimental) ([048adcf](https://github.com/Sogni-AI/sogni-client/commit/048adcfad99acd8ffb8197ad55f7d54679aacde8))
* Image enhancement with Flux model ([82488e7](https://github.com/Sogni-AI/sogni-client/commit/82488e7658b56902cee25e58bc1763c1392c5d46))
* Migrate account deposit to v3 ([71bfaac](https://github.com/Sogni-AI/sogni-client/commit/71bfaacca89c3a7f721b91ca39226650a2eb4ff5))
* Refactor image enhancement logic ([6728875](https://github.com/Sogni-AI/sogni-client/commit/67288759637c4b22266455ce1f1220d2590d7592))
* Remove blockchain provider since SDK does not need to call Base ([d5f8609](https://github.com/Sogni-AI/sogni-client/commit/d5f8609f29b9f9843913ecaf514516f490a60c61))
* Set project to error state if failed to sync it to server after not receiving any socket updates ([7ac63c4](https://github.com/Sogni-AI/sogni-client/commit/7ac63c40c5441578cc7beca4363a5301e6450fc3))
* Support for EIP712 on mainnet ([5e04e81](https://github.com/Sogni-AI/sogni-client/commit/5e04e8129f59bfac0ed6d65cc7c847ad622111b2))
* Support passing `provider` parameter when claiming reward ([71a045e](https://github.com/Sogni-AI/sogni-client/commit/71a045e60dbda63efe9f513bc9ffe8328f5e3dd2))
* Support rewards v4 API to query rewards scoped to ([ff0a713](https://github.com/Sogni-AI/sogni-client/commit/ff0a71387f602faba7da9a2e494f886a98881d95))
* Support uploading starting image and ControlNet input image before creating a project ([4fd8a5a](https://github.com/Sogni-AI/sogni-client/commit/4fd8a5a3597e7b3bb85c4a8c94cd2df798ca6bfe))
* update balance API and data format to support multiple token types. Support passing token type in Project request ([f227467](https://github.com/Sogni-AI/sogni-client/commit/f22746748f7da3df8dfd9f8fd0cb90a8f7269cac))


### BREAKING CHANGES

* `client.account.claimRewards` signature changed
* client.projects.estimateCost and client.projects.estimateEnhancementCost signature changed
* Balance data format has changed
* Signup signature is changed.Turnstile token is required for Signup

# [3.0.0-alpha.42](https://github.com/Sogni-AI/sogni-client/compare/v3.0.0-alpha.41...v3.0.0-alpha.42) (2025-07-15)


### Bug Fixes

* remove provider instance as it is not actually used ([62f384e](https://github.com/Sogni-AI/sogni-client/commit/62f384e82c4e5ae453bbec567ce58aa5ae1e7c72))
* update documentation ([5d09f39](https://github.com/Sogni-AI/sogni-client/commit/5d09f39181e058bd6d5706d8d919d7855bb6dd81))

# [3.0.0-alpha.41](https://github.com/Sogni-AI/sogni-client/compare/v3.0.0-alpha.40...v3.0.0-alpha.41) (2025-07-15)


### Features

* Allow passing string to `account.deposit` and `account.withdraw` ([c9397f1](https://github.com/Sogni-AI/sogni-client/commit/c9397f1436b7c198ba4be860414815c6fc637bf6))

# [3.0.0-alpha.40](https://github.com/Sogni-AI/sogni-client/compare/v3.0.0-alpha.39...v3.0.0-alpha.40) (2025-07-02)


### Features

* Default client to mainnet ([5f9e44f](https://github.com/Sogni-AI/sogni-client/commit/5f9e44f462cd1b6f5bddc30e523567fa8b671736))

# [3.0.0-alpha.39](https://github.com/Sogni-AI/sogni-client/compare/v3.0.0-alpha.38...v3.0.0-alpha.39) (2025-07-02)


### Features

* Support for EIP712 on mainnet ([5e04e81](https://github.com/Sogni-AI/sogni-client/commit/5e04e8129f59bfac0ed6d65cc7c847ad622111b2))

# [3.0.0-alpha.38](https://github.com/Sogni-AI/sogni-client/compare/v3.0.0-alpha.37...v3.0.0-alpha.38) (2025-06-30)


### Features

* Migrate account deposit to v3 ([71bfaac](https://github.com/Sogni-AI/sogni-client/commit/71bfaacca89c3a7f721b91ca39226650a2eb4ff5))

# [3.0.0-alpha.37](https://github.com/Sogni-AI/sogni-client/compare/v3.0.0-alpha.36...v3.0.0-alpha.37) (2025-06-29)


### Features

* Add support for `authenticated` socket event ([bc3d345](https://github.com/Sogni-AI/sogni-client/commit/bc3d3451e7640eb15f1368144bbc112298f640fa))

# [3.0.0-alpha.36](https://github.com/Sogni-AI/sogni-client/compare/v3.0.0-alpha.35...v3.0.0-alpha.36) (2025-06-29)


### Features

* Expose option to disable socket connection (Experimental) ([048adcf](https://github.com/Sogni-AI/sogni-client/commit/048adcfad99acd8ffb8197ad55f7d54679aacde8))

# [3.0.0-alpha.35](https://github.com/Sogni-AI/sogni-client/compare/v3.0.0-alpha.34...v3.0.0-alpha.35) (2025-06-25)


### Features

* Expose getNonce method as public ([694c041](https://github.com/Sogni-AI/sogni-client/commit/694c041431b99c4bae2d5dc8f22d327fed45771d))

# [3.0.0-alpha.34](https://github.com/Sogni-AI/sogni-client/compare/v3.0.0-alpha.33...v3.0.0-alpha.34) (2025-06-18)


### Features

* Decouple fetching balance from the refresh method ([a7d4f62](https://github.com/Sogni-AI/sogni-client/commit/a7d4f625fc29831fdd72fda65af622d303ef1d32))

# [3.0.0-alpha.33](https://github.com/Sogni-AI/sogni-client/compare/v3.0.0-alpha.32...v3.0.0-alpha.33) (2025-06-18)


### Bug Fixes

* Update typings to indicate that `unclaimed` field may be absent from balance ([a661e17](https://github.com/Sogni-AI/sogni-client/commit/a661e17f549c3a51003557acb5e3ee5e34877f9d))

# [3.0.0-alpha.32](https://github.com/Sogni-AI/sogni-client/compare/v3.0.0-alpha.31...v3.0.0-alpha.32) (2025-06-03)


### Features

* Add `provider` parameter to `client.account.transactionHistory` ([9de208a](https://github.com/Sogni-AI/sogni-client/commit/9de208aa478d745a0706d8960e033e4cc9e25d35))

# [3.0.0-alpha.31](https://github.com/Sogni-AI/sogni-client/compare/v3.0.0-alpha.30...v3.0.0-alpha.31) (2025-05-26)


### Features

* Default rewards provider to `base`, add provider param to queried rewards ([d84dcff](https://github.com/Sogni-AI/sogni-client/commit/d84dcff1d3e01b7154e62724d078cfd158d12317))

# [3.0.0-alpha.30](https://github.com/Sogni-AI/sogni-client/compare/v3.0.0-alpha.29...v3.0.0-alpha.30) (2025-05-26)


### Features

* Support passing `provider` parameter when claiming reward ([71a045e](https://github.com/Sogni-AI/sogni-client/commit/71a045e60dbda63efe9f513bc9ffe8328f5e3dd2))


### BREAKING CHANGES

* `client.account.claimRewards` signature changed

# [3.0.0-alpha.29](https://github.com/Sogni-AI/sogni-client/compare/v3.0.0-alpha.28...v3.0.0-alpha.29) (2025-05-26)


### Features

* Support rewards v4 API to query rewards scoped to ([ff0a713](https://github.com/Sogni-AI/sogni-client/commit/ff0a71387f602faba7da9a2e494f886a98881d95))

# [3.0.0-alpha.28](https://github.com/Sogni-AI/sogni-client/compare/v3.0.0-alpha.27...v3.0.0-alpha.28) (2025-05-15)


### Features

* Support uploading starting image and ControlNet input image before creating a project ([4fd8a5a](https://github.com/Sogni-AI/sogni-client/commit/4fd8a5a3597e7b3bb85c4a8c94cd2df798ca6bfe))

# [3.0.0-alpha.27](https://github.com/Sogni-AI/sogni-client/compare/v3.0.0-alpha.26...v3.0.0-alpha.27) (2025-05-14)


### Features

* Allow setting token type for image enhancement ([7420274](https://github.com/Sogni-AI/sogni-client/commit/7420274caf852b078d47e008b6065da70a456714))

# [3.0.0-alpha.26](https://github.com/Sogni-AI/sogni-client/compare/v3.0.0-alpha.25...v3.0.0-alpha.26) (2025-05-14)


### Bug Fixes

* Pass tokenType to jobRequest message. Make tokenType optional for project estimation ([9550d76](https://github.com/Sogni-AI/sogni-client/commit/9550d76ee3d40fb4321a157d0a5feb0fb680f183))

# [3.0.0-alpha.25](https://github.com/Sogni-AI/sogni-client/compare/v3.0.0-alpha.24...v3.0.0-alpha.25) (2025-05-13)


### Features

* Remove blockchain provider since SDK does not need to call Base ([d5f8609](https://github.com/Sogni-AI/sogni-client/commit/d5f8609f29b9f9843913ecaf514516f490a60c61))

# [3.0.0-alpha.24](https://github.com/Sogni-AI/sogni-client/compare/v3.0.0-alpha.23...v3.0.0-alpha.24) (2025-05-13)


### Features

* add tokenType to transaction list ([ee5951e](https://github.com/Sogni-AI/sogni-client/commit/ee5951ef9014ec6eed6a5b52acb5b8b1c5d1227d))

# [3.0.0-alpha.23](https://github.com/Sogni-AI/sogni-client/compare/v3.0.0-alpha.22...v3.0.0-alpha.23) (2025-05-13)


### Features

* add tokenType to estimateCost and estimateEnhancementCost methods ([1c97258](https://github.com/Sogni-AI/sogni-client/commit/1c97258facb2ddd687361a5172d5318329a70c43))


### BREAKING CHANGES

* client.projects.estimateCost and client.projects.estimateEnhancementCost signature changed

# [3.0.0-alpha.22](https://github.com/Sogni-AI/sogni-client/compare/v3.0.0-alpha.21...v3.0.0-alpha.22) (2025-05-12)


### Features

* Bump PROTOCOL_VERSION ([6e5f6b9](https://github.com/Sogni-AI/sogni-client/commit/6e5f6b91870fbd557ce235d0508216c1b4e93cad))

# [3.0.0-alpha.21](https://github.com/Sogni-AI/sogni-client/compare/v3.0.0-alpha.20...v3.0.0-alpha.21) (2025-05-12)


### Features

* add TokenType export and update LIB_VERSION from package.json ([f6110b5](https://github.com/Sogni-AI/sogni-client/commit/f6110b521715a076a7abb3010c68fbde8ea64b71))

# [3.0.0-alpha.20](https://github.com/Sogni-AI/sogni-client/compare/v3.0.0-alpha.19...v3.0.0-alpha.20) (2025-05-12)


### Features

* update balance API and data format to support multiple token types. Support passing token type in Project request ([f227467](https://github.com/Sogni-AI/sogni-client/commit/f22746748f7da3df8dfd9f8fd0cb90a8f7269cac))


### BREAKING CHANGES

* Balance data format has changed

# [3.0.0-alpha.19](https://github.com/Sogni-AI/sogni-client/compare/v3.0.0-alpha.18...v3.0.0-alpha.19) (2025-05-10)


### Features

* emit jobStarted, jobCompleted, and jobFailed events for better job tracking ([0e3bb33](https://github.com/Sogni-AI/sogni-client/commit/0e3bb33703868a3491edfac2c9f08325db0eb278))

# [3.0.0-alpha.18](https://github.com/Sogni-AI/sogni-client/compare/v3.0.0-alpha.17...v3.0.0-alpha.18) (2025-05-09)


### Features

* add support for receiving positivePrompt, negativePrompt, and jobIndex from jobInitiating and jobStarted events, these are useful for dynamic prompt result mapping ([d9873fa](https://github.com/Sogni-AI/sogni-client/commit/d9873fad77709afb72a02eb52ee5fd95e72244be))

# [3.0.0-alpha.17](https://github.com/Sogni-AI/sogni-client/compare/v3.0.0-alpha.16...v3.0.0-alpha.17) (2025-04-30)


### Bug Fixes

* Do not mark project as completed if not all jobs started yet ([812e5ac](https://github.com/Sogni-AI/sogni-client/commit/812e5accd8605a6a742beb16a53bca2be50b9a81))

# [3.0.0-alpha.16](https://github.com/Sogni-AI/sogni-client/compare/v3.0.0-alpha.15...v3.0.0-alpha.16) (2025-04-24)


### Bug Fixes

* Discard enhancement project before starting new one ([4293b2b](https://github.com/Sogni-AI/sogni-client/commit/4293b2b535ed8cfe76ce307de71c99bec799bd79))

# [3.0.0-alpha.15](https://github.com/Sogni-AI/sogni-client/compare/v3.0.0-alpha.14...v3.0.0-alpha.15) (2025-04-24)


### Bug Fixes

* Prevent job progress going down ([5cf69d3](https://github.com/Sogni-AI/sogni-client/commit/5cf69d375d3a284964ba423c4287d592538cd273))

# [3.0.0-alpha.14](https://github.com/Sogni-AI/sogni-client/compare/v3.0.0-alpha.13...v3.0.0-alpha.14) (2025-04-24)


### Features

* Refactor image enhancement logic ([6728875](https://github.com/Sogni-AI/sogni-client/commit/67288759637c4b22266455ce1f1220d2590d7592))

# [3.0.0-alpha.13](https://github.com/Sogni-AI/sogni-client/compare/v3.0.0-alpha.12...v3.0.0-alpha.13) (2025-04-24)


### Features

* Add prompt and style overrides for image enhancer ([35cd4a0](https://github.com/Sogni-AI/sogni-client/commit/35cd4a017361f919d42a2568fff6e2e7b4367949))

# [3.0.0-alpha.12](https://github.com/Sogni-AI/sogni-client/compare/v3.0.0-alpha.11...v3.0.0-alpha.12) (2025-04-23)


### Bug Fixes

* Copy size preset when enhancing image ([06ab629](https://github.com/Sogni-AI/sogni-client/commit/06ab629a9b10377c87406817d1e72a0cd35bd025))

# [3.0.0-alpha.11](https://github.com/Sogni-AI/sogni-client/compare/v3.0.0-alpha.10...v3.0.0-alpha.11) (2025-04-23)


### Features

* Image enhancement with Flux model ([82488e7](https://github.com/Sogni-AI/sogni-client/commit/82488e7658b56902cee25e58bc1763c1392c5d46))

# [3.0.0-alpha.11](https://github.com/Sogni-AI/sogni-client/compare/v3.0.0-alpha.10...v3.0.0-alpha.11) (2025-04-20)


### Features

* Add support for InstantID ControlNet ([2b032a8](https://github.com/Sogni-AI/sogni-client/commit/dbaa1e464d15635dc5e7db6c785bf25b0e8788a7))

# [3.0.0-alpha.10](https://github.com/Sogni-AI/sogni-client/compare/v3.0.0-alpha.9...v3.0.0-alpha.10) (2025-04-11)


### Features

* Add support for toast message events ([2b032a8](https://github.com/Sogni-AI/sogni-client/commit/2b032a83b3c28798a4df692c1cb6f090915191a6))

# [3.0.0-alpha.9](https://github.com/Sogni-AI/sogni-client/compare/v3.0.0-alpha.8...v3.0.0-alpha.9) (2025-04-07)


### Bug Fixes

* Set scheduler and timeStepSpacing to null by default ([ccc1fc8](https://github.com/Sogni-AI/sogni-client/commit/ccc1fc842b408f905fd786807be5b5df8895690b))

# [3.0.0-alpha.8](https://github.com/Sogni-AI/sogni-client/compare/v3.0.0-alpha.7...v3.0.0-alpha.8) (2025-04-02)


### Bug Fixes

* Fix project sync attempt counter ([b112c06](https://github.com/Sogni-AI/sogni-client/commit/b112c064b443186b1992a80da5612af001919107))

# [3.0.0-alpha.7](https://github.com/Sogni-AI/sogni-client/compare/v3.0.0-alpha.6...v3.0.0-alpha.7) (2025-04-02)


### Features

* Set project to error state if failed to sync it to server after not receiving any socket updates ([7ac63c4](https://github.com/Sogni-AI/sogni-client/commit/7ac63c40c5441578cc7beca4363a5301e6450fc3))

# [3.0.0-alpha.6](https://github.com/Sogni-AI/sogni-client/compare/v3.0.0-alpha.5...v3.0.0-alpha.6) (2025-04-02)


### Features

* Add new leaderboard types ([d6d3fb8](https://github.com/Sogni-AI/sogni-client/commit/d6d3fb8a7c5a84ff089d6b51bc448da26821174a))

# [3.0.0-alpha.5](https://github.com/Sogni-AI/sogni-client/compare/v3.0.0-alpha.4...v3.0.0-alpha.5) (2025-03-27)


### Features

* Add turnstile token parameter to claimReward ([a96f5e2](https://github.com/Sogni-AI/sogni-client/commit/a96f5e2b22fd879a717aae1c3fe6f60ad675d031))

# [3.0.0-alpha.4](https://github.com/Sogni-AI/sogni-client/compare/v3.0.0-alpha.3...v3.0.0-alpha.4) (2025-03-25)


### Features

* Allow insecure socket connections ([5da2b0a](https://github.com/Sogni-AI/sogni-client/commit/5da2b0abb57e0e8ab7c7c5de449ea7a04183b753))

# [3.0.0-alpha.3](https://github.com/Sogni-AI/sogni-client/compare/v3.0.0-alpha.2...v3.0.0-alpha.3) (2025-03-21)


### Bug Fixes

* Fix job.getResultUrl() bug ([ea90083](https://github.com/Sogni-AI/sogni-client/commit/ea900831cd578c5962236b70564cab0da4f2f7a8))

# [3.0.0-alpha.2](https://github.com/Sogni-AI/sogni-client/compare/v3.0.0-alpha.1...v3.0.0-alpha.2) (2025-03-21)


### Features

* Add job.getResultUrl() method to retrieve fresh download URL for a job ([82ce8d3](https://github.com/Sogni-AI/sogni-client/commit/82ce8d3cc9681800616185aac50e8f2102314ed4))

# [3.0.0-alpha.1](https://github.com/Sogni-AI/sogni-client/compare/v2.1.0-alpha.1...v3.0.0-alpha.1) (2025-03-17)


### Features

* Cloudflare Turnstile token is required during signup ([768b9c8](https://github.com/Sogni-AI/sogni-client/commit/768b9c8a46f05f7b196976d3a7aa8a1e512ca172))


### BREAKING CHANGES

* Signup signature is changed.Turnstile token is required for Signup

# [2.1.0-alpha.1](https://github.com/Sogni-AI/sogni-client/compare/v2.0.2...v2.1.0-alpha.1) (2025-02-04)


### Features

* Add basic ControlNet support ([220991d](https://github.com/Sogni-AI/sogni-client/commit/220991db5b16740b159d2cb0c3e746141fa4906f))

## [2.0.4](https://github.com/Sogni-AI/sogni-client/compare/v2.0.3...v2.0.4) (2025-05-14)


### Bug Fixes

* update documentation ([5d09f39](https://github.com/Sogni-AI/sogni-client/commit/5d09f39181e058bd6d5706d8d919d7855bb6dd81))

## [2.0.3](https://github.com/Sogni-AI/sogni-client/compare/v2.0.2...v2.0.3) (2025-05-14)


### Bug Fixes

* remove provider instance as it is not actually used ([62f384e](https://github.com/Sogni-AI/sogni-client/commit/62f384e82c4e5ae453bbec567ce58aa5ae1e7c72))

## [2.0.2](https://github.com/Sogni-AI/sogni-client/compare/v2.0.1...v2.0.2) (2025-02-04)


### Bug Fixes

* False "completed" event for project when there is lack of free workers ([e5d546d](https://github.com/Sogni-AI/sogni-client/commit/e5d546dfbe0cb692ec120156e1e90c3787def951))

## [2.0.1](https://github.com/Sogni-AI/sogni-client/compare/v2.0.0...v2.0.1) (2025-01-29)


### Bug Fixes

* Update autogenerated docs ([f470102](https://github.com/Sogni-AI/sogni-client/commit/f47010299ab4fd8943cd037fbf1dba56e323cada))

# [2.0.0](https://github.com/Sogni-AI/sogni-client/compare/v1.1.0...v2.0.0) (2025-01-29)


### Features

* Refresh token, output image size, project cancellation ([0a308c7](https://github.com/Sogni-AI/sogni-client/commit/0a308c759293a9a7a7efc3e4075434a316424c00))


### BREAKING CHANGES

* Changed signature for `client.account.setToken`
Before:
`client.account.setToken(username, token);`
Now:
`client.account.setToken(username, {token, refreshToken});`

# [1.1.0](https://github.com/Sogni-AI/sogni-client/compare/v1.0.2...v1.1.0) (2025-01-29)


### Features

* Custom output image size ([fe8957c](https://github.com/Sogni-AI/sogni-client/commit/fe8957cdc8b280b34dcbe5d395ffeed6de91fa56))
* Project cancellation ([00f704e](https://github.com/Sogni-AI/sogni-client/commit/00f704e2ef43164d024b50f30c8ea0c33c1a96cf))

## [1.0.2](https://github.com/Sogni-AI/sogni-client/compare/v1.0.1...v1.0.2) (2025-01-29)


### Bug Fixes

* Another fix for semantic-release gitnub plugin configuration ([b0e14b9](https://github.com/Sogni-AI/sogni-client/commit/b0e14b9a56c7c12d8d36235bd7ffaec204ed71af))

## [1.0.1](https://github.com/Sogni-AI/sogni-client/compare/v1.0.0...v1.0.1) (2025-01-29)


### Bug Fixes

* Fix semantic-release gitnub plugin configuration ([0e298b9](https://github.com/Sogni-AI/sogni-client/commit/0e298b9bb105a3b846f0c696be2147072b7097eb))

# 1.0.0 (2025-01-29)


### Features

* Add semantic-release ([54587c5](https://github.com/Sogni-AI/sogni-client/commit/54587c52c4a5c5d46ce111f625119087b06606e1))
