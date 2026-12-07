# Changelog

## [0.3.0](https://github.com/Saladikhanov/transpose/compare/v0.2.0...v0.3.0) (2026-12-07)


### Features

* **ai:** add tool calling and a JSON text mode to the AI layer ([#22](https://github.com/Saladikhanov/transpose/issues/22)) ([afc78a1](https://github.com/Saladikhanov/transpose/commit/afc78a1d7003f4f8142d143ac90a180becf98532))
* **api:** add the edit endpoints for chat edits on one element ([#27](https://github.com/Saladikhanov/transpose/issues/27)) ([4c7223b](https://github.com/Saladikhanov/transpose/commit/4c7223b148c7e6c65b61dc50eb5ce04a73dff0ff))
* **api:** add the links API for a flow ([#39](https://github.com/Saladikhanov/transpose/issues/39)) ([3f8c1d1](https://github.com/Saladikhanov/transpose/commit/3f8c1d1eda2158ae838143e186a2217d28e58527))
* **api:** add the Map endpoint with tools, partial trees, repair and fallback ([#23](https://github.com/Saladikhanov/transpose/issues/23)) ([b641ec9](https://github.com/Saladikhanov/transpose/commit/b641ec92437ed49881a9a786df90fd3946762936))
* **api:** add the upload of a flow of 1 to 5 screenshots ([#38](https://github.com/Saladikhanov/transpose/issues/38)) ([8ef3bad](https://github.com/Saladikhanov/transpose/commit/8ef3bad04ce518dc0013c827206eeb9f2ac74026))
* **edit:** add the patch core for chat edits ([#26](https://github.com/Saladikhanov/transpose/issues/26)) ([af1b6b2](https://github.com/Saladikhanov/transpose/commit/af1b6b2d45a780205f518d5d118a3159e5d43f0b))
* **manifest:** add the flow core, flow_links, link checks and the links event ([#37](https://github.com/Saladikhanov/transpose/issues/37)) ([791282f](https://github.com/Saladikhanov/transpose/commit/791282f3c76e17d29d3975279793eccc0c7902d1))
* **map:** add Map foundations: component lookup, prompts, events and migration ([#20](https://github.com/Saladikhanov/transpose/issues/20)) ([60e964e](https://github.com/Saladikhanov/transpose/commit/60e964ecbcde478a8cabf03bb00bfe254f7670a2))
* **web:** add Build screen and a live preview of the screen in Acme DS ([#24](https://github.com/Saladikhanov/transpose/issues/24)) ([6f099bb](https://github.com/Saladikhanov/transpose/commit/6f099bb6a7d757edae7a5ae4aee6975158fa1d34))
* **web:** add chat edits for the selected element with a diff card, Apply and Undo ([#29](https://github.com/Saladikhanov/transpose/issues/29)) ([d26143f](https://github.com/Saladikhanov/transpose/commit/d26143f311da3b28f52a416dfb5a154d001d4e69))
* **web:** add the flow state, the staging list and the screen strip ([#40](https://github.com/Saladikhanov/transpose/issues/40)) ([b8b65de](https://github.com/Saladikhanov/transpose/commit/b8b65deb41234c7511cf0dd61df735e5ee00f5e6))
* **web:** select an element in the preview for a chat edit ([#28](https://github.com/Saladikhanov/transpose/issues/28)) ([e47e66e](https://github.com/Saladikhanov/transpose/commit/e47e66e473f836822b3492c83d24c4cfea821f9f))


### Bug fixes

* **renderer:** render an empty slot as not given ([#35](https://github.com/Saladikhanov/transpose/issues/35)) ([ffbd5e2](https://github.com/Saladikhanov/transpose/commit/ffbd5e2fc77022be24bd31a3b4c24792bfb06a5b))


### Evals

* **dataset:** add 20 labelled screens written as HTML ([#31](https://github.com/Saladikhanov/transpose/issues/31)) ([5bfb109](https://github.com/Saladikhanov/transpose/commit/5bfb1098c27153cbc196e4cdbd0849989bd8e10a))
* **judge:** add the visual judge and the browser part of the quality floor ([#34](https://github.com/Saladikhanov/transpose/issues/34)) ([f54d036](https://github.com/Saladikhanov/transpose/commit/f54d0369a27c1d48074b61fc39cc4ecc4c80fbfa))
* **runner:** add the runner, the results file, the report and the CI gate ([#33](https://github.com/Saladikhanov/transpose/issues/33)) ([c3bd777](https://github.com/Saladikhanov/transpose/commit/c3bd777fc611fb43a6254e947638c61dfb3b3586))
* **scorers:** add the scorers for Analyze, Map and the quality floor ([#32](https://github.com/Saladikhanov/transpose/issues/32)) ([3b1d0e7](https://github.com/Saladikhanov/transpose/commit/3b1d0e70ffb3b74dada5e9c18e05bf28d320a055))

## [0.2.0](https://github.com/Saladikhanov/transpose/compare/v0.1.0...v0.2.0) (2026-12-01)


### Features

* **ai:** add the AI layer and the shared event and semantic tree schemas ([#14](https://github.com/Saladikhanov/transpose/issues/14)) ([edf932c](https://github.com/Saladikhanov/transpose/commit/edf932c5476688889a37b941647f6e0d042a57f6))
* **api:** add Postgres, the db package and the NestJS API skeleton ([#13](https://github.com/Saladikhanov/transpose/issues/13)) ([b016120](https://github.com/Saladikhanov/transpose/commit/b016120a7a02f0c6afa48316ddc52b6b54d31a1a))
* **api:** stream Analyze for one screenshot and save the approved plan ([#15](https://github.com/Saladikhanov/transpose/issues/15)) ([e5fb658](https://github.com/Saladikhanov/transpose/commit/e5fb65849cd148f2b31e24020dd40de1e7e01ee4))
* **ds:** add FormField, Panel, Dialog and Centered ([#11](https://github.com/Saladikhanov/transpose/issues/11)) ([b9dd47f](https://github.com/Saladikhanov/transpose/commit/b9dd47fb992c38706d105421cda53a0c2920df26))
* **ds:** add Select, SelectOption, FileInput, Image and the Split template ([#16](https://github.com/Saladikhanov/transpose/issues/16)) ([35e4100](https://github.com/Saladikhanov/transpose/commit/35e4100cc3e52522a29fa51858d789495d3efaa9))
* **ds:** add ten atoms with stories, tests and docs ([#9](https://github.com/Saladikhanov/transpose/issues/9)) ([61c8b9c](https://github.com/Saladikhanov/transpose/commit/61c8b9c70a7bd6ba6168bff3891e869be1689d9c))
* **ds:** add the Acme DS package with Storybook and Button ([#7](https://github.com/Saladikhanov/transpose/issues/7)) ([0fb3a89](https://github.com/Saladikhanov/transpose/commit/0fb3a8968bef889360abb75c1f9e73fe0ddd70cb))
* **manifest:** add the DS manifest, tree validation, renderer and codegen ([#12](https://github.com/Saladikhanov/transpose/issues/12)) ([c82f7c2](https://github.com/Saladikhanov/transpose/commit/c82f7c2736528ab5cabf86d9561728cb5c72e1dd))
* **web:** add the web app with upload, live Analyze and plan review ([#17](https://github.com/Saladikhanov/transpose/issues/17)) ([37f4337](https://github.com/Saladikhanov/transpose/commit/37f433750dac69b112d22348c29b1e8e2a89c710))

## 0.1.0 (2026-11-27)


### Features

* **tokens:** build Acme DS tokens from DTCG JSON ([#2](https://github.com/Saladikhanov/transpose/issues/2)) ([3710e2f](https://github.com/Saladikhanov/transpose/commit/3710e2f38050c6f81c2cba7842d5afc209eb6520))
