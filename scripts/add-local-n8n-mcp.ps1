# Connects Claude Code to the local n8n (Docker) over MCP.
# Run:  powershell -ExecutionPolicy Bypass -File scripts\add-local-n8n-mcp.ps1
# It asks for the MCP URL and token from n8n (Settings > Instance level MCP > Connect).
# The token is typed at the prompt only; it is not saved in this repo.

$default = "http://localhost:5678/mcp-server/http"
$url = Read-Host "MCP server URL from n8n (press Enter for $default)"
if ([string]::IsNullOrWhiteSpace($url)) { $url = $default }
$url = $url.Trim().Trim('<', '>', '"', "'")

$secure = Read-Host "Paste the access token from n8n (it stays hidden)" -AsSecureString
$token = [System.Net.NetworkCredential]::new("", $secure).Password.Trim().Trim('<', '>', '"', "'")
if ($token.StartsWith("Bearer ")) { $token = $token.Substring(7).Trim() }
if ([string]::IsNullOrWhiteSpace($token)) { Write-Host "No token entered. Nothing changed."; exit 1 }

claude mcp remove n8n-local 2>$null | Out-Null
claude mcp add --transport http n8n-local $url --header "Authorization: Bearer $token"
$token = $null
Write-Host ""
Write-Host "Check:"
claude mcp list
