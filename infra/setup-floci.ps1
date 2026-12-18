param(
    [string]$Endpoint = "http://localhost:4577",
    [string]$SubscriptionId = "00000000-0000-0000-0000-000000000001",
    [string]$Location = "eastus",
    [string]$ResourceGroupName = "car-racing-rg",
    [string]$AcrName = "carracingacr",
    [string]$AksName = "car-racing-aks",
    [string]$KeyVaultName = "car-racing-kv",
    [string]$StorageAccountName = "carracingstorage",
    [string]$BlobContainerName = "game-assets"
)

$ErrorActionPreference = "Stop"

function Invoke-FlociArmPut {
    param(
        [string]$Path,
        [string]$ApiVersion,
        [hashtable]$Body
    )
    $uri = "$Endpoint/subscriptions/$SubscriptionId/resourceGroups/$ResourceGroupName$Path`?api-version=$ApiVersion"
    $json = $Body | ConvertTo-Json -Depth 10
    return Invoke-RestMethod -Method Put -Uri $uri -ContentType "application/json" -Body $json
}

Write-Host "Provisioning Floci-AZ DevOps resources against $Endpoint..." -ForegroundColor Cyan

# 1. Resource Group
$rgUri = "$Endpoint/subscriptions/$SubscriptionId/resourcegroups/$ResourceGroupName`?api-version=2021-04-01"
$rgBody = @{ location = $Location } | ConvertTo-Json
$rg = Invoke-RestMethod -Method Put -Uri $rgUri -ContentType "application/json" -Body $rgBody
Write-Host "[OK] Resource Group: $($rg.name) ($($rg.id))" -ForegroundColor Green

# 2. Azure Container Registry (ACR)
$acr = Invoke-FlociArmPut -Path "/providers/Microsoft.ContainerRegistry/registries/$AcrName" -ApiVersion "2023-07-01" -Body @{
    location = $Location
    sku      = @{ name = "Basic" }
    properties = @{
        adminUserEnabled = $true
    }
}
Write-Host "[OK] ACR: $($acr.name) | LoginServer: $($acr.properties.loginServer) ($($acr.id))" -ForegroundColor Green

# 3. AKS Cluster
$aks = Invoke-FlociArmPut -Path "/providers/Microsoft.ContainerService/managedClusters/$AksName" -ApiVersion "2023-10-01" -Body @{
    location = $Location
    properties = @{
        dnsPrefix = "carracing"
        agentPoolProfiles = @(
            @{
                name   = "nodepool1"
                count  = 2
                vmSize = "Standard_DS2_v2"
                mode   = "System"
            }
        )
    }
}
Write-Host "[OK] AKS Cluster: $($aks.name) | FQDN: $($aks.properties.fqdn) ($($aks.id))" -ForegroundColor Green

# 4. Key Vault
$kv = Invoke-FlociArmPut -Path "/providers/Microsoft.KeyVault/vaults/$KeyVaultName" -ApiVersion "2023-07-01" -Body @{
    location = $Location
    properties = @{
        tenantId = "00000000-0000-0000-0000-000000000000"
        sku      = @{ family = "A"; name = "standard" }
        accessPolicies = @()
    }
}
Write-Host "[OK] Key Vault: $($kv.name) | VaultUri: $($kv.properties.vaultUri) ($($kv.id))" -ForegroundColor Green

# 5. Storage Account
$sa = Invoke-FlociArmPut -Path "/providers/Microsoft.Storage/storageAccounts/$StorageAccountName" -ApiVersion "2023-01-01" -Body @{
    location = $Location
    kind     = "StorageV2"
    sku      = @{ name = "Standard_LRS" }
}
Write-Host "[OK] Storage Account: $($sa.name) ($($sa.id))" -ForegroundColor Green

# 6. Blob Storage Container
$container = Invoke-FlociArmPut -Path "/providers/Microsoft.Storage/storageAccounts/$StorageAccountName/blobServices/default/containers/$BlobContainerName" -ApiVersion "2023-01-01" -Body @{
    properties = @{
        publicAccess = "None"
    }
}
Write-Host "[OK] Blob Container: $($container.name) ($($container.id))" -ForegroundColor Green

Write-Host "`nAll Floci-AZ DevOps resources provisioned successfully." -ForegroundColor Cyan
