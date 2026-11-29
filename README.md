# Mifkata.com

Source for mifkata.com, a personal blog of long-form posts and short notes, built as a static Astro site.

## 📑 Contents

- [📦 Requirements](#-requirements)
- [🔧 Installation](#-installation)
- [🔩 Configuration](#-configuration)
- [📁 Project structure](#-project-structure)
- [🧪 Development](#-development)
- [🚀 Deployment](#-deployment)

## 📦 Requirements

- [make](https://www.gnu.org/software/make/)
- [mise](https://mise.jdx.dev/getting-started.html)

  ```sh
  curl -fsSL https://mise.run | sh
  echo 'eval "$(~/.local/bin/mise activate zsh)"' >> "${ZDOTDIR:-$HOME}/.zshrc"
  ```

- [pnpm](https://pnpm.io/installation) 12.9.1+

  ```sh
  curl -fsSL https://get.pnpm.io/install.sh | sh -
  ```

- Node.js 22.23.4+, installed by `make setup`
- Lefthook 2.2.2+, installed by `make setup`
- yq 4.54.1+, installed by `make setup`

## 🔧 Installation

1. Get the code.

   ```sh
   git clone git@github.com:mifkata/blog.git
   cd blog
   ```

2. Install dependencies.

   ```sh
   make install
   pnpm install
   ```

3. Create your local configuration. Every value in [`.env.example`](.env.example) is optional for local development.

   ```sh
   cp .env.example .env
   ```

4. Start the development server.

   ```sh
   make dev
   ```

5. Open <http://localhost:4321> and check that the home page loads.

## 🔩 Configuration

Set these in `.env`. [`terraform/main.tf`](terraform/main.tf) sets `SITE_URL` and the Giscus values for deployed builds.

| Variable                    | Required | Default                 | Description                                                                                                                                        |
| :-------------------------- | :------- | :---------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SITE_URL`                  | No       | `http://localhost:4321` | Site address passed to Astro in [`astro.config.mjs`](astro.config.mjs).                                                                            |
| `PUBLIC_GISCUS_REPO`        | No       | Empty                   | GitHub repository that stores post comments. Used in [`Comments.astro`](src/components/post/Comments/Comments.astro).                              |
| `PUBLIC_GISCUS_REPO_ID`     | No       | Empty                   | Repository ID from [giscus.app](https://giscus.app).                                                                                               |
| `PUBLIC_GISCUS_CATEGORY`    | No       | Empty                   | GitHub Discussions category for comments.                                                                                                          |
| `PUBLIC_GISCUS_CATEGORY_ID` | No       | Empty                   | Category ID from [giscus.app](https://giscus.app).                                                                                                 |
| `GITHUB_TOKEN`              | No       | Empty                   | Raises the GitHub API limit when the build reads star counts in [`linkActivity.ts`](src/helpers/linkActivity.ts). Any token works, with no scopes. |

## 📁 Project structure

| Path                                       | Purpose                                 |
| :----------------------------------------- | :-------------------------------------- |
| [`src/content/blog/`](src/content/blog/)   | Long-form posts in MDX                  |
| [`src/content/notes/`](src/content/notes/) | Short notes in MDX                      |
| [`src/data/`](src/data/)                   | Books, quotes, series and tags as JSON  |
| [`src/components/`](src/components/)       | Components with their stories and tests |
| [`src/pages/`](src/pages/)                 | Site routes                             |
| [`public/`](public/)                       | Static files served as they are         |
| [`.storybook/`](.storybook/)               | Storybook configuration                 |
| [`terraform/`](terraform/)                 | Cloudflare Pages infrastructure         |

## 🧪 Development

Run every command from the project root. `make help` lists the `make` targets.

| Command                | Action                                   |
| :--------------------- | :--------------------------------------- |
| `pnpm storybook`       | Starts Storybook at `localhost:9009`     |
| `pnpm storybook:build` | Builds Storybook to `./dist/storybook/`  |
| `make build`           | Builds the production site to `./dist/`  |
| `make start`           | Builds the site, then previews it        |
| `pnpm test`            | Runs tests in watch mode                 |
| `pnpm test:run`        | Runs tests once                          |
| `make fast`            | Runs typecheck, lint and format checks   |
| `make check`           | Typechecks, builds, then runs every test |
| `pnpm typecheck`       | Checks types with `astro check`          |
| `pnpm lint`            | Checks for linting errors                |
| `pnpm lint:fix`        | Fixes linting errors                     |
| `pnpm format`          | Fixes formatting; only checks it in CI   |
| `pnpm format:fix`      | Fixes formatting                         |
| `pnpm astro ...`       | Runs Astro CLI commands                  |

Git hooks fix lint and formatting in staged files before each commit, reject messages that do not follow Conventional Commits, and run `make check` before each push. Enable them in a fresh clone with `bd hooks install --beads`.

## 🚀 Deployment

The site runs on Cloudflare Pages, provisioned with [Terraform](https://developer.hashicorp.com/terraform/install) from [`terraform/`](terraform/). Cloudflare deploys `main` on each push once GitHub is connected.

1. Create the variables file, then fill in your values.

   ```sh
   cd terraform
   cp terraform.tfvars.example terraform.tfvars
   ```

2. Export a Cloudflare API token with the permissions in the table below. `<api-token>` is your token.

   ```sh
   export TF_VAR_cloudflare_api_token="<api-token>"
   ```

3. Create the infrastructure.

   ```sh
   terraform init && terraform apply
   ```

4. Authorize GitHub in Cloudflare: Workers & Pages → project → Settings → Builds & deployments → Connect to GitHub.

| Scope   | Resource         | Permission |
| :------ | :--------------- | :--------- |
| Account | Cloudflare Pages | Edit       |
| Zone    | DNS              | Edit       |
