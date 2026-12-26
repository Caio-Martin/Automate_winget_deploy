// Aplica o tema salvo antes da primeira pintura (carregado sincrono no <head>).
// Sem isso, quem escolheu o escuro num sistema claro via um clarao ate o
// app.js/pagina.js rodar no fim do <body>. Sem tema salvo, o CSS segue o sistema.
(function () {
    try {
        var t = localStorage.getItem("winget-toolkit-theme");
        if (t === "light" || t === "dark") document.documentElement.setAttribute("data-theme", t);
    } catch (e) { /* sem localStorage */ }
})();
