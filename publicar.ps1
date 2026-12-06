# Regera a prestacao de contas a partir do banco e publica (commit + push).
# Uso:  .\publicar.ps1
$ErrorActionPreference = "Stop"
$repo = $PSScriptRoot
$sistema = Join-Path $repo "..\Sistema CiclujurPA"
$saida = Join-Path $repo "index.html"

Write-Host "Gerando index.html a partir do banco..." -ForegroundColor Cyan
Push-Location $sistema
python gen_html_prestacao.py $saida
Pop-Location

Push-Location $repo
if (git status --porcelain index.html) {
    git add index.html
    git commit -m ("Atualiza prestacao de contas - {0}" -f (Get-Date -Format "yyyy-MM-dd"))
    git push
    Write-Host "Publicado." -ForegroundColor Green
} else {
    Write-Host "Nenhuma alteracao na pagina." -ForegroundColor Yellow
}
Pop-Location
