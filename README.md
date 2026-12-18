# Car Racing AKS

## Workflows
- **Dev CI (`.github/workflows/ci-dev.yml`)**: Runs on push to `main`. Builds the Docker image, pushes `:<sha>` and `:dev-latest` to ACR, and deploys to the AKS `dev` namespace.
- **Prod Release (`.github/workflows/release-prod.yml`)**: Runs on `v*` tags or published GitHub releases. Builds/tags `:<tag>` and `:prod-latest`, pushes to ACR, and deploys to the AKS `prod` namespace.

## Connect GitHub Repository
1. Create a repository under `https://github.com/Callmeavi` (e.g. `car-racing-aks`).
2. Initialize and push this directory:
   ```bash
   git init
   git add .
   git commit -m "Initial commit"
   git branch -M main
   git remote add origin https://github.com/Callmeavi/car-racing-aks.git
   git push -u origin main
   ```
3. In GitHub **Settings -> Secrets and variables -> Actions**, configure:
   - **Secrets**: `AZURE_CREDENTIALS` (Service Principal JSON for `azure/login@v2`)
   - **Variables**: `ACR_NAME`, `ACR_LOGIN_SERVER`, `AKS_CLUSTER_NAME`, `AKS_RESOURCE_GROUP`

## Self-Hosted Runner & Floci-AZ
Both workflows target `runs-on: [self-hosted, linux]` so they can reach a local **Floci-AZ** (local Azure/ACR/AKS) environment:
1. Start Floci-AZ and ensure `az`, `docker`, and `kubectl` are installed and configured on the runner host.
2. In your GitHub repo, go to **Settings -> Actions -> Runners -> New self-hosted runner** and follow the registration commands on the host.
3. Ensure the runner service runs with access to the Docker daemon (`docker` group) and your Floci-AZ endpoint/kubeconfig.
