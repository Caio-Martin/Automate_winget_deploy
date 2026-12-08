#!/usr/bin/env node
// Converte a saida de "winget show --id <ID> -e" (varios pacotes, um apos o
// outro, cada um precedido de "===== show --id <ID> ...") em
// scripts/dados/winget.json: fabricante, site, licenca e versao de cada app.
//
// A saida vem do winget real da VM de teste (Windows 11), nao da memoria nem
// de documentacao. Recoletar sempre que entrar app novo:
//   1. rodar "winget show --id <ID> -e --source <fonte>" de todos os apps na VM
//   2. node scripts/detalhes-winget.js <saida.txt> AAAA-MM-DD
//
// Uso: node scripts/detalhes-winget.js <saida-do-winget-show.txt> <data-da-coleta>
"use strict";

const fs = require("fs");
const path = require("path");

const DESTINO = path.join(__dirname, "dados", "winget.json");
const CAMPOS = {
    "Version": "versao",
    "Publisher": "fabricante",
    "Publisher Url": "siteFabricante",
    "Homepage": "site",
    "License": "licenca",
    "License Url": "urlLicenca",
};

function ehUrl(s) {
    return /^(https?|ms-windows-store):\/\//i.test(s);
}

function interpretar(texto) {
    const blocos = texto.split(/^===== show --id /m).slice(1);
    const saida = {};
    for (const bloco of blocos) {
        const linhas = bloco.split(/\r?\n/);
        const id = linhas[0].split(/\s+/)[0];
        const achou = linhas.find((l) => l.startsWith("Found "));
        if (!achou) throw new Error(`${id}: o winget nao encontrou o pacote`);
        const d = { nomeWinget: achou.replace(/^Found /, "").replace(/ \[[^\]]+\]$/, "") };
        for (const l of linhas) {
            const m = l.match(/^([A-Za-z ]+): (.+)$/);
            if (m && CAMPOS[m[1]] && !(CAMPOS[m[1]] in d)) d[CAMPOS[m[1]]] = m[2].trim();
        }
        if (d.versao === "Unknown") delete d.versao;
        // Apps da Store trazem um link no lugar do nome da licenca.
        if (d.licenca && ehUrl(d.licenca)) {
            if (/^https?:/i.test(d.licenca) && !d.urlLicenca) d.urlLicenca = d.licenca;
            d.licenca = "Termos do fabricante";
        }
        for (const k of ["site", "siteFabricante", "urlLicenca"]) {
            if (d[k] && !/^https?:\/\//i.test(d[k])) delete d[k];
        }
        saida[id] = d;
    }
    return saida;
}

module.exports = { interpretar, DESTINO };

if (require.main === module) {
    const [arquivo, data] = process.argv.slice(2);
    if (!arquivo || !/^\d{4}-\d{2}-\d{2}$/.test(data || "")) {
        console.error("uso: node scripts/detalhes-winget.js <saida.txt> AAAA-MM-DD");
        process.exit(2);
    }
    const pacotes = interpretar(fs.readFileSync(arquivo, "utf8"));
    fs.mkdirSync(path.dirname(DESTINO), { recursive: true });
    fs.writeFileSync(DESTINO, JSON.stringify({ coletadoEm: data, pacotes }, null, 2) + "\n");
    console.log(`${Object.keys(pacotes).length} pacotes em ${DESTINO}`);
}
