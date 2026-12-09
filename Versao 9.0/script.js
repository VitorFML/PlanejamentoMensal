
const agora = new Date();
let Percentual = 0
let PercentualMeta = 0
let metaMensalPrometida = 0;

const meses = [
    "JANEIRO", "FEVEREIRO", "MARÇO", "ABRIL",
    "MAIO", "JUNHO", "JULHO", "AGOSTO",
    "SETEMBRO", "OUTUBRO", "NOVEMBRO", "DEZEMBRO"
];

const mesAtualIndex = agora.getMonth();
const anoAtual = agora.getFullYear();
const diaHoje = agora.getDate();
//const totalPraProduzir = 8000;


document.getElementById("mes").innerText =
    `${meses[mesAtualIndex]} ${anoAtual}
    PRODUTIVIDADE`;


const diasDoMes = new Date(anoAtual, mesAtualIndex + 1, 0).getDate();



let ultimoConteudoTxt = "";
let ultimoMinuto = -1;

async function carregarDados() {
    try {
        const response = await fetch("http://brmanempipo01:1880/getQty", {
            cache: "no-store"
        });

        PercentualMeta = 0;
        const texto = await response.text();

        // Pega o minuto exato
        const minutoAtual = new Date().getMinutes();

        if (texto === ultimoConteudoTxt && minutoAtual === ultimoMinuto) return;

        ultimoConteudoTxt = texto;
        ultimoMinuto = minutoAtual; // Salva o novo minuto

        let objetoTexto = "{\n" + texto + "\n}";
        objetoTexto = objetoTexto.replace(/,\s*}/g, "\n}");

        const dados = eval("(" + objetoTexto + ")");

        metaMensalPrometida =
             Number(dados.metaMensalPrometida || 0);

        montarCalendario(dados);

    } catch (erro) {
        console.error("Erro ao atualizar dados:", erro);
    }
}

let planoAteAgora = 0;


function montarCalendario(dados) {
    planoAteAgora = 0;
    const calendar = document.getElementById("calendar");
    calendar.innerHTML = "";
    

    let totalProduzido = 0;
    let totalPlano = 0;
    let totaisPorModelo = {};

    let planoAteOntem = 0;
    let produzidoAteOntem = 0;
    let totalNaoProduzidoReplanejado = 0;   

    // 1. Descobre qual dia da semana cai o dia 1
    const primeiroDiaMes = new Date(anoAtual, mesAtualIndex, 1).getDay();

    // 2. Descobre quantos dias teve o mês passado
    const diasMesAnterior = new Date(anoAtual, mesAtualIndex, 0).getDate();

    let qtdDiasVazios = 0;

    // Se o mês começar em Domingo (0) ou Segunda (1), não criamos dias fantasmas.
    if (primeiroDiaMes > 1) {
        qtdDiasVazios = primeiroDiaMes - 1;
    }

    const nomesDias = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];

    // Desenha os cartões fantasmas antes de começar o mês atual
    for (let i = qtdDiasVazios; i > 0; i--) {
        const diaPassado = diasMesAnterior - i + 1;
        const dataPassada = new Date(anoAtual, mesAtualIndex - 1, diaPassado);
        const nomeSemana = nomesDias[dataPassada.getDay()];

        const divVazia = document.createElement("div");
        divVazia.classList.add("day");

        // Deixa o cartão "apagado" e impede que ele seja clicado
        divVazia.style.opacity = "0.5";
        divVazia.style.backgroundColor = "#e4e4e4";
        divVazia.style.pointerEvents = "none";
        divVazia.style.border = "1px dashed #ccc";
        divVazia.style.display = "flex";
        divVazia.style.flexDirection = "column";
        divVazia.style.justifyContent = "space-between";

        divVazia.innerHTML = `
            <div class="day-number" style="color: #888;">Dia ${diaPassado} ${nomeSemana}</div>
            <div class="detalhes-producao"></div>
            <div class="prod" style="background: #d4d4d4;">
                <strong style="color: #666;">-</strong> / -
            </div>
            <div class="modelo">
                <strong></strong>
            </div>
        `;
        calendar.appendChild(divVazia);
    }
    // --- FIM DOS DIAS FANTASMAS ---

    let qtdDiasUteis = 0;
    let qtdSabados = 0;
    let qtdFeriados = 0;

    for (let dia = 1; dia <= diasDoMes; dia++) {
        // 1. Descobre qual é o dia da semana logo no começo
        const semanaDay = diaDaSemana(dia, mesAtualIndex, anoAtual);

        // 2. Se for domingo ('dom'), pula tudo e vai para o próximo dia
        if (semanaDay === 'dom') {
            continue;
        }

        let isFeriado = dados[dia] && dados[dia].feriado === true;

        if (isFeriado) {
            qtdFeriados++;
        } else if (semanaDay === 'sab') {
            qtdSabados++;
        } else {
            qtdDiasUteis++;
        }

        const dadosDia = dados[dia] ?? {};
        const replanejarDiferenca = dadosDia.replanejarDiferenca === true;
        // A meta diária agora é a soma das metas cadastradas por modelo.
        // Mantém compatibilidade com dias antigos que ainda possuam apenas "plano".
        let plano = 0;
        if (dadosDia.metas && typeof dadosDia.metas === 'object') {
            plano = Object.values(dadosDia.metas)
                .reduce((soma, valor) => soma + Number(valor || 0), 0);
        } else {
            plano = Number(dadosDia.plano ?? 0);
        }

        let produzidoDia = 0;
        let modelosArr = [];

if (dadosDia.producao && typeof dadosDia.producao === 'object') {

    // Mostra os modelos cadastrados na produção
    for (const [nomeModelo, qtd] of Object.entries(dadosDia.producao)) {

        const quantidade = Number(qtd || 0);

        produzidoDia += quantidade;

        // Mostra SOMENTE o produzido
        modelosArr.push(
            `<span><b>${nomeModelo}:</b> ${quantidade}</span>`
        );

        if (!totaisPorModelo[nomeModelo]) {
            totaisPorModelo[nomeModelo] = 0;
        }

        totaisPorModelo[nomeModelo] += quantidade;
    }


    // Se o modelo possui META mas ainda não tem produção,
    // ele aparece começando em ZERO.
    if (dadosDia.metas && typeof dadosDia.metas === 'object') {

        for (const nomeModelo of Object.keys(dadosDia.metas)) {

            if (!Object.prototype.hasOwnProperty.call(
                dadosDia.producao,
                nomeModelo
            )) {

                modelosArr.push(
                    `<span><b>${nomeModelo}:</b> 0</span>`
                );
            }
        }
    }
} else {
            produzidoDia = Number(dadosDia.produzido ?? 0);
            if (dadosDia.modelo && dadosDia.modelo !== "-") {
                modelosArr.push(`<span>${dadosDia.modelo}</span>`);
            }
        }

        let htmlModelos = modelosArr.length > 0 ? modelosArr.join('') : "";

        const indicadorReplanejado =
            replanejarDiferenca
                ? `
                    <span
                        class="indicador-replanejado"
                        title="Diferença replanejada"
                    >
                        R
                    </span>
                `
                : "";

            if (replanejarDiferenca) {

                const naoProduzido =
                    Math.max(
                        Number(plano) - Number(produzidoDia),
                        0
                    );

                totalNaoProduzidoReplanejado += naoProduzido;
            }

        totalProduzido += produzidoDia;
        totalPlano += plano;

        if (dia < diaHoje) { // O sinal "<" garante que o dia de hoje fique de fora!
            planoAteOntem += Number(plano);
            produzidoAteOntem += Number(produzidoDia);
        }

        let textoPercentualDia = "";
        let corTextoPercentual = "#00000000";

        if (plano > 0) {
            let valorPerc = (produzidoDia / plano) * 100;
            textoPercentualDia = valorPerc.toFixed(0) + "%";

            // Se estivermos avaliando o card do dia de HOJE
            if (dia === diaHoje) {
                const relogio = new Date(); // Pega a hora exata da atualização
                const minutosAtuais = (relogio.getHours() * 60) + relogio.getMinutes();

                const inicioTurno = 6 * 60; // 06:00 convertido para minutos (360)
                const fimTurno = inicioTurno + 528; // 14:48 convertido para minutos (888)

                if (minutosAtuais < inicioTurno) {
                    // Antes das 06:00, o turno não começou, fica transparente
                    corTextoPercentual = "#00000000";
                } else {
                    let metaDinamicaPerc = 100; // Se passou das 14:48, cobra 100%

                    // Se estiver no meio do turno, calcula a meta exata do minuto
                    if (minutosAtuais < fimTurno) {
                        const minutosTrabalhados = minutosAtuais - inicioTurno;
                        metaDinamicaPerc = (minutosTrabalhados / 528) * 100;
                    }

                    // A MÁGICA: Compara o produzido com a meta do minuto!
                    if (valorPerc >= metaDinamicaPerc) {
                        corTextoPercentual = "#4d9703"; // Verde (No ritmo ou adiantado)
                    } else {
                        corTextoPercentual = "#CB333B"; // Vermelho (Atrasado)
                    }
                }
            }
            // Se for um dia do PASSADO (mantém sua regra original)
            else {
                if (valorPerc > 0 && valorPerc <= 89) {
                    corTextoPercentual = "#CB333B";
                } else if (valorPerc >= 90) {
                    corTextoPercentual = "#4d9703";
                }
            }
        }

        const dayDiv = document.createElement("div");
        dayDiv.classList.add("day");

        // ABRIR MODAL
        dayDiv.style.cursor = "pointer";
        dayDiv.onclick = () => abrirModal(
            dia,
            dadosDia.metas || {},
            dadosDia.producao || {},
            isFeriado,
            plano,
            dadosDia.replanejarDiferenca === true
        );
        //

        dayDiv.style.display = "flex";
        dayDiv.style.flexDirection = "column";
        dayDiv.style.justifyContent = "space-between";

        if (dia <= diaHoje) {
            planoAteAgora = Number(plano) + Number(planoAteAgora);
        }

        if (isFeriado) {
            // 🟣 FERIADO: Borda roxa e fundo levemente arroxeado
            dayDiv.style.borderLeft = "15px solid #8E44AD";
            dayDiv.style.backgroundColor = "#faf7fc"; // (Opcional) destaca o fundo
            
        } else if (diaHoje === dia) {
            // 🔵 HOJE: Borda Azul
            dayDiv.style.borderLeft = "15px solid #0990CF";
            
        } else if (dia > diaHoje && plano > 0) {
            // 🟡 FUTURO: Borda Amarela
            dayDiv.style.borderLeft = "15px solid rgb(250, 243, 38)";
            
        } else if (plano > 0) {
            // 🟢 / 🔴 PASSADO: Avalia a meta
            if (produzidoDia >= 0.9 * plano) {
                dayDiv.style.borderLeft = "15px solid #8ee13a"; // Verde (Bateu 90% ou mais)
            } else {
                dayDiv.style.borderLeft = "15px solid #CB333B"; // Vermelho (Não bateu)
            }
        }


        dayDiv.innerHTML = `

    ${indicadorReplanejado}

    <div class="day-number">Dia ${dia} ${semanaDay}</div>

    <div class="detalhes-producao">
        ${htmlModelos}
    </div>

    <div class="prod">
        <strong>${produzidoDia}</strong> / ${plano}
    </div>

    <div class="modelo">
        <strong style="color: ${corTextoPercentual}; font-size: 0.6em;">
            ${textoPercentualDia}
        </strong>
    </div>
`;

        calendar.appendChild(dayDiv);
    }
    if(document.getElementById('qtdUteis')) {
        document.getElementById('qtdUteis').innerText = qtdDiasUteis;
        document.getElementById('qtdSabados').innerText = qtdSabados;
        document.getElementById('qtdFeriados').innerText = qtdFeriados;
    }

    const totalPlanoRealAjustado =
    Math.max(
        totalPlano - totalNaoProduzidoReplanejado,
        0
    );

document.getElementById("totalGeral").innerText =
    `${totalProduzido} / ${totalPlanoRealAjustado}`;

    // Proteção: Só calcula porcentagem se o plano total for maior que zero
    if (totalPlano > 0) {
        Percentual = 100 * (totalProduzido / totalPlano);
    } else {
        Percentual = 0;
    }

    // Calcula a meta esperada até a data atual em relação ao total do mês
    if (totalPlano > 0 && planoAteAgora > 0) {
        PercentualMeta = 100 * (planoAteAgora / totalPlano);
    } else {
        PercentualMeta = 0;
    }

    const percentualColor = document.getElementById("totalPercentual");

    // Controle de cor (Abaixo de 90% = Vermelho, Acima = Verde)
    if (planoAteAgora > 0) {
        if ((totalProduzido / planoAteAgora) < 0.9) {
            percentualColor.style.color = "#CB333B"; // Vermelho
        } else {
            percentualColor.style.color = "#8ee13a"; // Verde
        }
    } else {
        percentualColor.style.color = ""; // Cor padrão
    }

    Percentual = Percentual.toFixed(1) + "%";
    PercentualMeta = PercentualMeta.toFixed(1) + "%";

    document.getElementById("totalPercentual").innerText = `${Percentual}`;
    document.getElementById("totalPercentualEsperado").innerText = `${PercentualMeta}`;

    const backlog = produzidoAteOntem - planoAteOntem;
    const elementoBacklog = document.getElementById("valorBacklog");

    if (backlog < 0) {
        elementoBacklog.innerText = backlog; // Ex: -150
        elementoBacklog.style.color = "#CB333B"; // Fica Vermelho (Atrasado)
    } else if (backlog > 0) {
        elementoBacklog.innerText = "+" + backlog; // Ex: +50
        elementoBacklog.style.color = "#8ee13a"; // Fica Verde (Adiantado)
    } else {
        elementoBacklog.innerText = "0";
        elementoBacklog.style.color = "#ffffff"; // Fica Branco (Exatamente na meta)
    }

    // ========================================================
// TOTAL PROMETIDO
// ========================================================

// Total produzido / Meta Mensal Prometida
document.getElementById("totalGeralPrometido").innerText =
    `${totalProduzido} / ${metaMensalPrometida}`;


// -------------------------
// PERCENTUAL ATUAL
// -------------------------

let percentualPrometidoAtual = 0;

if (metaMensalPrometida > 0) {

    percentualPrometidoAtual =
        100 * (
            totalProduzido /
            metaMensalPrometida
        );

}

document.getElementById(
    "totalPercentualPrometido"
).innerText =
    percentualPrometidoAtual.toFixed(1) + "%";


// -------------------------
// PERCENTUAL ESPERADO
// -------------------------

let percentualPrometidoEsperado = 0;

if (metaMensalPrometida > 0) {

    percentualPrometidoEsperado =
        100 * (
            planoAteAgora /
            metaMensalPrometida
        );

}

document.getElementById(
    "totalPercentualEsperadoPrometido"
).innerText =
    percentualPrometidoEsperado.toFixed(1) + "%";


// -------------------------
// BACKLOG PROMETIDO
// -------------------------

const backlogPrometido =
    produzidoAteOntem - planoAteOntem;

const elementoBacklogPrometido =
    document.getElementById(
        "valorBacklogPrometido"
    );


if (backlogPrometido < 0) {

    elementoBacklogPrometido.innerText =
        backlogPrometido;

    elementoBacklogPrometido.style.color =
        "#CB333B";

}
else if (backlogPrometido > 0) {

    elementoBacklogPrometido.innerText =
        "+" + backlogPrometido;

    elementoBacklogPrometido.style.color =
        "#8ee13a";

}
else {

    elementoBacklogPrometido.innerText = "0";

    elementoBacklogPrometido.style.color =
        "#ffffff";
}


// -------------------------
// COR DO PERCENTUAL ATUAL
// -------------------------

const percentualPrometidoColor =
    document.getElementById(
        "totalPercentualPrometido"
    );

if (planoAteAgora > 0) {

    if (
        (totalProduzido / planoAteAgora)
        < 0.9
    ) {

        percentualPrometidoColor.style.color =
            "#CB333B";

    } else {

        percentualPrometidoColor.style.color =
            "#8ee13a";

    }

}

    // ========================================================
    // PREPARAÇÃO DA MEMÓRIA DOS GRÁFICOS
    // ========================================================
    globalLabelsDias = [];
    globalDadosGerais = [];
    globalMetasDiarias = []; 
    globalDadosPorModelo = {};

    let contadorIndex = 0;
    for (let d = 1; d <= diasDoMes; d++) {
        // Pula apenas os domingos
        if (diaDaSemana(d, mesAtualIndex, anoAtual) === 'dom') continue;

        globalLabelsDias.push("Dia " + d); 
        
        let dadosDiaGrafico = dados[d] ?? {};
        let prodTotalDia = 0;
        let metaDesteDia = 0;
        if (dadosDiaGrafico.metas && typeof dadosDiaGrafico.metas === 'object') {
            metaDesteDia = Object.values(dadosDiaGrafico.metas)
                .reduce((soma, valor) => soma + Number(valor || 0), 0);
        } else {
            metaDesteDia = Number(dadosDiaGrafico.plano || 0);
        }

        // Soma a produção do dia e guarda os modelos individuais que apareceram
        if (dadosDiaGrafico.producao) {
            for (const [nome, qtd] of Object.entries(dadosDiaGrafico.producao)) {
                prodTotalDia += Number(qtd);
                
                // Se esse modelo apareceu pela primeira vez no mês, cria a gaveta dele 
                // e preenche os dias anteriores (que ele não existia) com 0
                if (!globalDadosPorModelo[nome]) {
                    globalDadosPorModelo[nome] = new Array(contadorIndex).fill(0);
                }
                
                // Guarda a quantidade desse modelo na posição do dia atual
                globalDadosPorModelo[nome][contadorIndex] = Number(qtd);
            }
        }
        
        // Garante que os modelos que não foram produzidos HOJE ganhem um "0"
        // para a linha do gráfico não perder o sincronismo com os dias
        for (let modelo in globalDadosPorModelo) {
            if (globalDadosPorModelo[modelo][contadorIndex] === undefined) {
                globalDadosPorModelo[modelo][contadorIndex] = 0;
            }
        }
        
        globalMetasDiarias.push(metaDesteDia);
        globalDadosGerais.push(prodTotalDia); 
        contadorIndex++;
    }


    renderizarResumoModelos(totaisPorModelo);
}

function planoAteAgoravalidation() {

}

function diaDaSemana(dia, mesIndex, ano) {
    const dias = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];
    const data = new Date(ano, mesIndex, dia);
    return dias[data.getDay()];
}

function abrirModalMetaMensal() {

    const modal =
        document.getElementById(
            "modalMetaMensal"
        );

    const input =
        document.getElementById(
            "inputMetaMensalPrometida"
        );


    input.value =
        metaMensalPrometida > 0
            ? metaMensalPrometida
            : "";


    modal.classList.add("mostrar");
}

function fecharModalMetaMensal() {

    document.getElementById(
        "modalMetaMensal"
    ).classList.remove("mostrar");

}

function recarregarPagina() {
    location.reload();
}

async function pegarUltimaModificacao() {
    try {
        const response = await fetch('http://brmanempipo01:1880/getAtt');

        if (!response.ok) {
            throw new Error('Erro ao chamar API: ' + response.status);
        }

        const data = await response.text();
        return data.trim();
    } catch (err) {
        console.error(err);
        return "Erro ao buscar atualização";
    }
}

async function salvarMetaMensalPrometida() {

    const input =
        document.getElementById(
            "inputMetaMensalPrometida"
        );

    const valor =
        Number(input.value);


    if (valor <= 0) {

        alert(
            "Informe uma Meta Mensal válida."
        );

        return;
    }


    try {

        const response = await fetch(
            "http://brmanempipo01:1880/atualizarMetaMensal",
            {
                method: "POST",

                headers: {
                    "Content-Type":
                        "application/json"
                },

                body: JSON.stringify({
                    metaMensalPrometida: valor
                })
            }
        );


        if (response.ok) {

            metaMensalPrometida = valor;

            fecharModalMetaMensal();

            carregarDados();

        } else {

            alert(
                "Erro ao salvar a Meta Mensal."
            );

        }


    } catch (erro) {

        console.error(
            "Erro ao salvar Meta Mensal:",
            erro
        );

        alert(
            "Erro de comunicação com o Node-RED."
        );

    }

}

async function AtualizaUltimaModificacao() {
    let dataMod = await pegarUltimaModificacao();
    document.getElementById("ultimaAtualizacao").innerText =
        `Ultima Atualização: ${dataMod}h`;
}

setInterval(AtualizaUltimaModificacao, 20000);


const HorasAtualiza = 6 * 60 * 60 * 1000;


carregarDados();
AtualizaUltimaModificacao();

setInterval(carregarDados, 5000);

setInterval(recarregarPagina, HorasAtualiza);


// --- FUNÇÕES DO MODAL DE EDIÇÃO ---

// Escape simples para impedir que caracteres especiais em nomes antigos
// quebrem o HTML dos inputs ao reabrir o modal.
function escaparHtml(valor = "") {
    return String(valor)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function abrirModal(dia, metas = {}, producao = {}, feriado = false, planoAntigo = 0, replanejarDiferenca = false) {
    
    document.getElementById("modalEdicao").classList.add("mostrar");
    document.getElementById("tituloModalDia").innerText = `Editar Dia ${dia}`;
    document.getElementById("diaEditadoAtual").value = dia;
    document.getElementById("checkFeriado").checked = Boolean(feriado);
    document.getElementById("checkReplanejarDiferenca").checked =Boolean(replanejarDiferenca);

    const container = document.getElementById("containerModelos");
    container.innerHTML = "";

    const metasValidas = metas && typeof metas === "object" ? metas : {};
    const producaoValida = producao && typeof producao === "object" ? producao : {};

    // Junta modelos existentes na meta e na produção para não perder nenhum registro.
    const todosModelos = new Set([
        ...Object.keys(metasValidas),
        ...Object.keys(producaoValida)
    ]);

    if (todosModelos.size > 0) {
        todosModelos.forEach(nome => {
            adicionarLinhaModelo(
                nome,
                Number(metasValidas[nome] || 0),
                Number(producaoValida[nome] || 0)
            );
        });
    } else {
        adicionarLinhaModelo();
    }

    // Aviso apenas para registros antigos, que tinham um plano geral sem meta por modelo.
    const avisoAntigo = document.getElementById("avisoPlanoAntigo");
    if (avisoAntigo) avisoAntigo.remove();

    if (
        Object.keys(metasValidas).length === 0 &&
        Number(planoAntigo) > 0
    ) {
        const aviso = document.createElement("div");
        aviso.id = "avisoPlanoAntigo";
        aviso.className = "aviso-plano-antigo";
        aviso.innerHTML = `
            Este dia possui uma meta antiga de <strong>${Number(planoAntigo)}</strong>.
            Distribua esse valor entre os modelos antes de salvar.
        `;
        document.querySelector(".sessao-modelos h3").insertAdjacentElement("afterend", aviso);
    }

    atualizarTotaisModal();
}

function fecharModal() {
    document.getElementById("modalEdicao").classList.remove("mostrar");
}

function adicionarLinhaModelo(nome = "", meta = "", produzido = "") {
    const container = document.getElementById("containerModelos");
    const div = document.createElement("div");
    div.classList.add("linha-modelo");

    div.innerHTML = `
        <input
            type="text"
            class="input-nome-modelo"
            placeholder="Modelo"
            value="${escaparHtml(nome)}"
        >

        <input
            type="number"
            class="input-meta-modelo"
            placeholder="Meta"
            value="${meta}"
            min="0"
            step="1"
            oninput="atualizarTotaisModal()"
        >

        <input
            type="number"
            class="input-produzido-modelo"
            placeholder="Produzido"
            value="${produzido}"
            min="0"
            step="1"
            oninput="atualizarTotaisModal()"
        >

        <button
            class="botao-remover-modelo"
            onclick="removerLinhaModelo(this)"
            title="Remover modelo"
            type="button"
        >X</button>
    `;

    container.appendChild(div);
    atualizarTotaisModal();
}

function removerLinhaModelo(botao) {
    botao.parentElement.remove();

    const container = document.getElementById("containerModelos");
    if (container.children.length === 0) {
        adicionarLinhaModelo();
    }

    atualizarTotaisModal();
}

function atualizarTotaisModal() {
    let metaTotal = 0;
    let produzidoTotal = 0;

    document.querySelectorAll("#containerModelos .linha-modelo").forEach(linha => {
        const meta = Number(linha.querySelector(".input-meta-modelo")?.value || 0);
        const produzido = Number(linha.querySelector(".input-produzido-modelo")?.value || 0);

        metaTotal += meta;
        produzidoTotal += produzido;
    });

    const percentual = metaTotal > 0
        ? (produzidoTotal / metaTotal) * 100
        : 0;

    const saldo =
    produzidoTotal - metaTotal;
    document.getElementById("metaTotalModal").innerText = metaTotal;
    document.getElementById("produzidoTotalModal").innerText = produzidoTotal;
    document.getElementById("percentualModal").innerText = percentual.toFixed(1) + "%";

    const saldoEl =
    document.getElementById("saldoModal");

if (saldo > 0) {

    saldoEl.innerText =
        "+" + saldo;

    saldoEl.style.color =
        "#4d9703";

}
else if (saldo < 0) {

    saldoEl.innerText =
        saldo;

    saldoEl.style.color =
        "#CB333B";

}
else {

    saldoEl.innerText =
        "0";

    saldoEl.style.color =
        "#003865";

}

    const percentualEl = document.getElementById("percentualModal");
    if (metaTotal <= 0) {
        percentualEl.style.color = "#555";
    } else if (percentual >= 90) {
        percentualEl.style.color = "#4d9703";
    } else {
        percentualEl.style.color = "#CB333B";
    }
}

async function salvarDadosModal() {
    const dia = document.getElementById("diaEditadoAtual").value;
    const container = document.getElementById("containerModelos");
    const linhas = container.getElementsByClassName("linha-modelo");
    const isFeriadoMarcado = document.getElementById("checkFeriado").checked;
    const isReplanejarDiferencaMarcado = document.getElementById("checkReplanejarDiferenca").checked;

    const metasAtualizadas = {};
    const producaoAtualizada = {};

    let planoTotal = 0;
    const nomesEncontrados = new Set();

    for (const linha of linhas) {
        const nome = linha
            .querySelector(".input-nome-modelo")
            .value
            .trim()
            .toUpperCase();

        const meta = Number(
            linha.querySelector(".input-meta-modelo").value || 0
        );

        const produzido = Number(
            linha.querySelector(".input-produzido-modelo").value || 0
        );

        // Ignora linha totalmente vazia.
        if (nome === "" && meta === 0 && produzido === 0) {
            continue;
        }

        // Não aceita quantidade sem modelo.
        if (nome === "") {
            alert("Informe o nome do modelo nas linhas que possuem Meta ou Produzido.");
            linha.querySelector(".input-nome-modelo").focus();
            return;
        }

        // Evita duas linhas com o mesmo modelo.
        if (nomesEncontrados.has(nome)) {
            alert(`O modelo "${nome}" está repetido. Deixe apenas uma linha para cada modelo.`);
            linha.querySelector(".input-nome-modelo").focus();
            return;
        }

        nomesEncontrados.add(nome);

        metasAtualizadas[nome] = meta;
        producaoAtualizada[nome] = produzido;
        planoTotal += meta;
    }

    const dadosParaSalvar = {
    dia: dia,
    dados: {
        plano: planoTotal,
        metas: metasAtualizadas,
        producao: producaoAtualizada,
        feriado: isFeriadoMarcado,
        replanejarDiferenca: isReplanejarDiferencaMarcado
        }
    };

    console.log("Dados enviados ao Node-RED:", dadosParaSalvar);

    try {
        const btnSalvar = document.querySelector(".botao-salvar");
        btnSalvar.innerText = "Salvando...";
        btnSalvar.disabled = true;

        const response = await fetch("http://brmanempipo01:1880/atualizarDia", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(dadosParaSalvar)
        });

        if (response.ok) {
            fecharModal();
            await carregarDados();
        } else {
            alert("Erro ao salvar os dados. Verifique a conexão com o Node-RED.");
        }

    } catch (erro) {
        console.error("Erro na requisição POST:", erro);
        alert("Erro de comunicação com o servidor.");
    } finally {
        const btnSalvar = document.querySelector(".botao-salvar");
        btnSalvar.innerText = "Salvar Alterações";
        btnSalvar.disabled = false;
    }
}

// ==========================================
// FUNÇÕES DE NAVEGAÇÃO E SIDEBAR
// ==========================================

function toggleSidebar() {
    const sidebar = document.getElementById("minhaSidebar");
    const body = document.body;
    
    // Apenas abre e fecha, mantendo o ícone ☰ intacto
    sidebar.classList.toggle("expandida");
    body.classList.toggle("menu-aberto");
}

function mudarTela(idTela) {
    // 1. Esconde tudo
    document.getElementById("telaDashboard").style.display = "none";
    document.getElementById("telaModelos").style.display = "none";
    
    // 2. Acende o botão correto no Menu
    document.querySelectorAll('.menu-link').forEach(link => {
        link.classList.remove('ativo'); // Apaga todos
    });
    document.getElementById('link-' + idTela).classList.add('ativo'); // Acende o clicado
    
    // 3. Mostra a tela selecionada
    if (idTela === 'telaModelos') {
        document.getElementById(idTela).style.display = "flex";
        setTimeout(() => {
            if (chartPizza) chartPizza.resize();
            if (chartLinha) chartLinha.resize();
        }, 10);
    } else {
        document.getElementById(idTela).style.display = "block";
    }
    
    // 4. Recolhe o menu
    const sidebar = document.getElementById("minhaSidebar");
    const body = document.body;
    sidebar.classList.remove("expandida");
    body.classList.remove("menu-aberto");
}
// ==========================================
// GRAFICOS
// ==========================================
let chartPizza = null;
let chartLinha = null;

// Memória Global para os Gráficos
let globalLabelsDias = [];
let globalDadosGerais = [];
let globalDadosPorModelo = {};
let globalMetasDiarias = []; // Adicionei o "let" aqui

function renderizarResumoModelos(totais) {
    const modelosOrdenados = Object.entries(totais).sort((a, b) => b[1] - a[1]);

    // --- 1. PREENCHE OS KPIs ---
    let diasProduzidos = globalDadosGerais.filter(v => v > 0).length;
    let somaTotal = globalDadosGerais.reduce((a, b) => a + b, 0);
    
    // KPI 1: Média Diária
    document.getElementById("kpiMediaDiaria").innerText = diasProduzidos > 0 ? (somaTotal / diasProduzidos).toFixed(0) + " unid" : "0";
    
    // KPI 2: Dias de Meta Batida (DINÂMICO DIA A DIA)
    let diasNaMeta = 0;
    for (let i = 0; i < globalDadosGerais.length; i++) {
        let prodReal = globalDadosGerais[i];
        let metaDia = globalMetasDiarias[i]; // Puxa a meta específica daquele dia
        
        // Verifica se havia plano para o dia E se a equipe atingiu ou passou dele
        if (metaDia > 0 && prodReal >= metaDia) {
            diasNaMeta++;
        }
    }
    document.getElementById("kpiDiasMeta").innerText = diasNaMeta + (diasNaMeta === 1 ? " dia" : " dias");
    
    // KPI 3: Melhor Dia do Mês (RECORDE)
    let maxDiaVal = Math.max(...globalDadosGerais);
    let diaRecordeIndex = globalDadosGerais.indexOf(maxDiaVal);
    document.getElementById("kpiMelhorDia").innerText = maxDiaVal > 0 ? `${globalLabelsDias[diaRecordeIndex]} (${maxDiaVal})` : "-";
    
    // --- 2. MONTA A LISTA INTERATIVA (FILTRO) ---
    const divLista = document.getElementById("listaFiltroModelos");
    
    // O botão "Todos" fica fora da grade para ocupar toda a largura
    divLista.innerHTML = `
        <div class="item-filtro ativo btn-todos" onclick="filtrarGrafico('TODOS', this)">
            <span>🏍️ Todos os Modelos</span>
            <strong style="color: #003865; font-size: 18px;">${somaTotal}</strong>
        </div>
        <div id="gridDosModelos"></div>
    `;

    const gridModelos = document.getElementById("gridDosModelos");
    const cores = ['#003865', '#0990CF', '#8ee13a', '#f5b041', '#af7ac5', '#48c9b0', '#e74c3c', '#fa988d'];
    let nomesPizza = [];
    let valoresPizza = [];

    modelosOrdenados.forEach((modelo, index) => {
        let cor = cores[index % cores.length];
        nomesPizza.push(modelo[0]);
        valoresPizza.push(modelo[1]);

        gridModelos.innerHTML += `
            <div class="item-filtro" onclick="filtrarGrafico('${modelo[0]}', this)">
                <span><span style="color:${cor}">⬤</span> ${modelo[0]}</span>
                <strong>${modelo[1]}</strong>
            </div>
        `;
    });

    // --- 3. DESENHA O GRÁFICO DE PIZZA ---
    const ctxPizza = document.getElementById('graficoPizza').getContext('2d');
    if (chartPizza) chartPizza.destroy();
    
    Chart.register(ChartDataLabels);

    chartPizza = new Chart(ctxPizza, {
        type: 'doughnut',
        data: {
            labels: nomesPizza,
            datasets: [{ data: valoresPizza, backgroundColor: cores, borderWidth: 2 }]
        },
        plugins: [ChartDataLabels], 
        options: { 
            responsive: true, 
            maintainAspectRatio: false, 
            layout: {
                padding: 30 
            },
            plugins: { 
                legend: { position: 'right' },
                datalabels: {
                    color: '#333333', 
                    anchor: 'end',    
                    align: 'end',     
                    offset: 5,        
                    font: {
                        weight: 'bold',
                        size: 11      
                    },
                    formatter: (valor, contexto) => {
                        let total = 0;
                        let dadosArray = contexto.chart.data.datasets[0].data;
                        dadosArray.forEach(dado => { total += dado; });
                        let porcentagem = (valor * 100 / total).toFixed(1);
                        
                        return porcentagem < 3 ? null : porcentagem + '%'; 
                    }
                }
            } 
        }
    });

    // --- 4. DESENHA O GRÁFICO DE LINHA (INICIAL: TODOS) ---
    desenharGraficoLinha('Todos os Modelos', globalDadosGerais);
}

function desenharGraficoLinha(nomeModelo, arrayDados) {
    const ctxLinha = document.getElementById('graficoLinha').getContext('2d');
    document.getElementById("tituloGraficoLinha").innerText = "Produção Diária: " + nomeModelo;

    if (chartLinha) chartLinha.destroy();

    let dadosSeguros = Array.isArray(arrayDados) ? arrayDados : [];

    // Troca zeros por null para fazer a ponte voadora (spanGaps)
    const dadosTratados = dadosSeguros.map(valor => (valor === 0 ? null : valor));

    chartLinha = new Chart(ctxLinha, {
        type: 'line',
        data: {
            labels: globalLabelsDias,
            datasets: [{
                label: 'Motos Produzidas',
                data: dadosTratados,
                spanGaps: true,      // Conecta os pontos flutuando
                borderColor: '#0990CF',
                backgroundColor: 'rgba(9, 144, 207, 0.2)',
                borderWidth: 3,
                tension: 0.3, 
                fill: true,
                pointBackgroundColor: '#0990CF', 
                pointRadius: 4 
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: { 
                y: { 
                    beginAtZero: true,
                    ticks: {
                        maxTicksLimit: 6,
                        padding: 10
                    }
                } 
            },
            plugins: {
                datalabels: {
                    align: 'end',     
                    anchor: 'end',    
                    offset: 4,        
                    color: '#003865', 
                    font: {
                        weight: 'bold',
                        size: 12
                    },
                    formatter: function(value) {
                        return value > 0 ? value : null;
                    }
                }
            }
        }
    });
}

function filtrarGrafico(nomeModelo, elementoClicado) {
    // 1. Limpa a marcação azul de todos os botões
    document.querySelectorAll('.item-filtro').forEach(el => el.classList.remove('ativo'));
    
    // 2. Coloca a marcação azul no botão que acabou de ser clicado
    if (elementoClicado) {
        elementoClicado.classList.add('ativo');
    }

    // 3. Busca a memória do modelo selecionado
    let dadosParaGrafico = [];
    if (nomeModelo === 'TODOS') {
        dadosParaGrafico = globalDadosGerais;
    } else {
        dadosParaGrafico = globalDadosPorModelo[nomeModelo];
    }

    if (!dadosParaGrafico) {
        dadosParaGrafico = new Array(globalLabelsDias.length).fill(0);
    }

    // 4. Manda desenhar
    desenharGraficoLinha(nomeModelo, dadosParaGrafico);
}