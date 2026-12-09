
// Calendário Histórico: esta mesma página roda isolada em um iframe com ?historico=1&mes=MM&ano=AAAA.
// Cada período é uma nova instância da página (estado próprio, nada compartilhado com o calendário atual).
const API_BASE = (typeof window.EMOTORS_API_BASE === 'string' && window.EMOTORS_API_BASE) || "http://brmanempipo01:1880";
const MODO_HISTORICO = new URLSearchParams(location.search).get('historico') === '1';
const periodoHistorico = MODO_HISTORICO ? lerPeriodoHistoricoDaUrl() : null;
const agora = periodoHistorico ? new Date(periodoHistorico.ano, periodoHistorico.mes - 1, 1) : new Date();
let Percentual = 0
let PercentualMeta = 0
let metaMensalPrometida = 0;
let PlanoDeHoje = 0;
let diferencaPlanoAteOntem = 0;

const meses = [
    "JANEIRO", "FEVEREIRO", "MARÇO", "ABRIL",
    "MAIO", "JUNHO", "JULHO", "AGOSTO",
    "SETEMBRO", "OUTUBRO", "NOVEMBRO", "DEZEMBRO"
];

const mesAtualIndex = agora.getMonth();
const anoAtual = agora.getFullYear();
// Mês histórico encerrado: todos os dias contam como passados.
const diaHoje = periodoHistorico ? new Date(anoAtual, mesAtualIndex + 1, 0).getDate() + 1 : agora.getDate();
//const totalPraProduzir = 8000;
// Competência da tela (MM_AAAA): o Node-RED recusa gravações de uma tela de outro mês.
const COMPETENCIA_TELA = `${String(mesAtualIndex + 1).padStart(2, '0')}_${anoAtual}`;
// Estado exclusivo do Calendário Histórico (cada iframe/período tem o seu).
const CHAVE_PERIODO_HISTORICO = 'emotors.historico.periodo';
const CHAVE_TOKEN_HISTORICO = 'emotors.historico.token';
let historicoVersao = null;       // hash do backup carregado: detecta alterações concorrentes
let historicoEditavel = false;
let historicoPeriodos = [];
let historicoGravando = false;


document.getElementById("mes").innerText = MODO_HISTORICO
    ? (periodoHistorico ? `HISTÓRICO · ${meses[mesAtualIndex]} ${anoAtual}
    PRODUTIVIDADE` : 'CALENDÁRIO HISTÓRICO')
    : `${meses[mesAtualIndex]} ${anoAtual}
    PRODUTIVIDADE`;


const diasDoMes = new Date(anoAtual, mesAtualIndex + 1, 0).getDate();



let ultimoConteudoTxt = "";
let ultimoMinuto = -1;

async function carregarDados() {
    if (MODO_HISTORICO) return carregarDadosHistorico();
    try {
        const response = await fetch(API_BASE + "/getQty", {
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
    let metaMasterAteOntem = 0;
    let metaMasterAteHoje = 0;   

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
        // Plano Master é independente do planejamento Diário.
        const metaMasterDia = Object.values(dadosDia.metasMaster || {})
            .reduce((soma, valor) => soma + Number(valor || 0), 0);
        if (dia < diaHoje) metaMasterAteOntem += metaMasterDia;
        if (dia <= diaHoje) metaMasterAteHoje += metaMasterDia;
        // A meta diária agora é a soma das metas cadastradas por modelo.
        // Mantém compatibilidade com dias antigos que ainda possuam apenas "plano".
        let plano = 0;
        if (((dadosDia.metasDiario !== undefined) ? dadosDia.metasDiario : dadosDia.metas) && typeof ((dadosDia.metasDiario !== undefined) ? dadosDia.metasDiario : dadosDia.metas) === 'object') {
            plano = Object.values(((dadosDia.metasDiario !== undefined) ? dadosDia.metasDiario : dadosDia.metas))
                .reduce((soma, valor) => soma + Number(valor || 0), 0);
        } else {
            plano = Number(dadosDia.plano ?? 0);
        }

        let produzidoDia = 0;
        let modelosArr = [];

if (((dadosDia.producaoDiario !== undefined) ? dadosDia.producaoDiario : dadosDia.producao) && typeof ((dadosDia.producaoDiario !== undefined) ? dadosDia.producaoDiario : dadosDia.producao) === 'object') {

    // Mostra os modelos cadastrados na produção
    for (const [nomeModelo, qtd] of Object.entries(((dadosDia.producaoDiario !== undefined) ? dadosDia.producaoDiario : dadosDia.producao))) {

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
    if (((dadosDia.metasDiario !== undefined) ? dadosDia.metasDiario : dadosDia.metas) && typeof ((dadosDia.metasDiario !== undefined) ? dadosDia.metasDiario : dadosDia.metas) === 'object') {

        for (const nomeModelo of Object.keys(((dadosDia.metasDiario !== undefined) ? dadosDia.metasDiario : dadosDia.metas))) {

            if (!Object.prototype.hasOwnProperty.call(
                ((dadosDia.producaoDiario !== undefined) ? dadosDia.producaoDiario : dadosDia.producao),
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
                PlanoDeHoje = Number(plano);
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
            ((dadosDia.metasDiario !== undefined) ? dadosDia.metasDiario : dadosDia.metas) || {},
            ((dadosDia.producaoDiario !== undefined) ? dadosDia.producaoDiario : dadosDia.producao) || {},
            isFeriado,
            plano,
            dadosDia.replanejarDiferenca === true,
            dadosDia.metasMaster || {}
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
        PercentualMeta = 100 * (planoAteAgora / totalPlanoRealAjustado);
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
    
diferencaPlanoAteOntem = metaMasterAteOntem;
    
    percentualPrometidoEsperado =
        100 * (
            diferencaPlanoAteOntem /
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
    produzidoAteOntem - metaMasterAteOntem;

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

if (metaMasterAteHoje > 0) {
    const desempenhoContraMaster = totalProduzido / metaMasterAteHoje;
    percentualPrometidoColor.style.color =
        desempenhoContraMaster < 0.9 ? "#CB333B" : "#8ee13a";
} else {
    percentualPrometidoColor.style.color = "";
}

    // ========================================================
    // PREPARAÇÃO DA MEMÓRIA DOS GRÁFICOS (Diário, Master e Produzido)
    // ========================================================
    globalLabelsDias = [];
    globalDadosGerais = [];
    globalMetasDiarias = [];
    globalDadosPorModelo = {};
    globalTotaisMasterPorModelo = {};
    globalMapaMasterPorModelo = {};
    globalMapaProduzidoPorModelo = {};

    let contadorIndex = 0;
    for (let d = 1; d <= diasDoMes; d++) {
        const dadosDiaGrafico = dados[d] || {};
        // A tela diária original não considera os domingos. As novas matrizes
        // devem obedecer à mesma regra para evitar totais divergentes.
        if (diaDaSemana(d, mesAtualIndex, anoAtual) === 'dom') continue;
        const master = dadosDiaGrafico.metasMaster || {};
        const producao = dadosDiaGrafico.producaoDiario !== undefined
            ? dadosDiaGrafico.producaoDiario : (dadosDiaGrafico.producao || {});

        // Matrizes incluem todos os dias do mês, inclusive domingos.
        Object.entries(master).forEach(([nome, qtd]) => {
            if (!globalMapaMasterPorModelo[nome]) globalMapaMasterPorModelo[nome] = Array(diasDoMes).fill(0);
            const valor = Number(qtd || 0);
            globalMapaMasterPorModelo[nome][d - 1] = valor;
            globalTotaisMasterPorModelo[nome] = (globalTotaisMasterPorModelo[nome] || 0) + valor;
        });
        Object.entries(producao).forEach(([nome, qtd]) => {
            if (!globalMapaProduzidoPorModelo[nome]) globalMapaProduzidoPorModelo[nome] = Array(diasDoMes).fill(0);
            globalMapaProduzidoPorModelo[nome][d - 1] = Number(qtd || 0);
        });

        // O gráfico de linha usa os mesmos dias da matriz (sem domingos).
        globalLabelsDias.push('Dia ' + d);
        const metasDiario = dadosDiaGrafico.metasDiario !== undefined
            ? dadosDiaGrafico.metasDiario : dadosDiaGrafico.metas;
        const metaDesteDia = metasDiario && typeof metasDiario === 'object'
            ? Object.values(metasDiario).reduce((soma, v) => soma + Number(v || 0), 0)
            : Number(dadosDiaGrafico.plano || 0);
        let prodTotalDia = 0;
        Object.entries(producao).forEach(([nome, qtd]) => {
            prodTotalDia += Number(qtd || 0);
            if (!globalDadosPorModelo[nome]) globalDadosPorModelo[nome] = Array(contadorIndex).fill(0);
            globalDadosPorModelo[nome][contadorIndex] = Number(qtd || 0);
        });
        Object.keys(globalDadosPorModelo).forEach(nome => {
            if (globalDadosPorModelo[nome][contadorIndex] === undefined)
                globalDadosPorModelo[nome][contadorIndex] = 0;
        });
        globalMetasDiarias.push(metaDesteDia);
        globalDadosGerais.push(prodTotalDia);
        contadorIndex++;
    }
    renderizarResumoModelos(totaisPorModelo);
    renderizarLinhaTempoModelos('gradePlanoMaster', globalMapaMasterPorModelo);
    renderizarLinhaTempoModelos('gradeProduzidoDiario', globalMapaProduzidoPorModelo);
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
    aplicarSomenteLeituraModais();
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
        const response = await fetch(API_BASE + '/getAtt');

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

    if (MODO_HISTORICO) {
        try {
            await enviarHistorico('atualizarMetaMensal', { metaMensalPrometida: valor });
            fecharModalMetaMensal();
            await carregarDadosHistorico();
        } catch (erro) {
            alert('Erro ao salvar a Meta Mensal histórica: ' + erro.message);
        }
        return;
    }


    try {

        const response = await fetch(
            API_BASE + "/atualizarMetaMensal",
            {
                method: "POST",

                headers: {
                    "Content-Type":
                        "application/json"
                },

                body: JSON.stringify({
                    metaMensalPrometida: valor,
                    competencia: COMPETENCIA_TELA
                })
            }
        );

        if (await tratarRecusaCompetencia(response)) return;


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

const HorasAtualiza = 6 * 60 * 60 * 1000;


if (MODO_HISTORICO) {
    iniciarModoHistorico();
} else {
    setInterval(AtualizaUltimaModificacao, 20000);

    carregarDados();
    AtualizaUltimaModificacao();

    setInterval(carregarDados, 5000);

    setInterval(recarregarPagina, HorasAtualiza);

    // Virada do mês: recarrega para a tela passar a representar o novo mês/banco.
    setInterval(() => {
        const hoje = new Date();
        if (hoje.getMonth() !== mesAtualIndex || hoje.getFullYear() !== anoAtual) recarregarPagina();
    }, 30000);
}

// Recusa do Node-RED por virada pendente/em andamento ou tela de outro mês.
async function tratarRecusaCompetencia(response) {
    if (response.status !== 409 && response.status !== 423) return false;
    let erro = 'Gravação recusada pelo servidor.';
    try { erro = (await response.json()).erro || erro; } catch (e) { /* resposta sem JSON */ }
    alert(erro);
    if (response.status === 409) recarregarPagina();
    return true;
}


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

// PLANO MASTER: modelos independentes, produção compartilhada e somente leitura.
let producaoModalFonte = {};
let planoAntigoModal = 0;
let abaPlanoAtual = 'diario';
function abrirModal(dia, metas = {}, producao = {}, feriado = false, planoAntigo = 0, replanejarDiferenca = false, metasMaster = {}) {
    document.getElementById('modalEdicao').classList.add('mostrar');
    document.getElementById('tituloModalDia').innerText = `Editar Dia ${dia}`;
    document.getElementById('diaEditadoAtual').value = dia;
    document.getElementById('checkFeriado').checked = Boolean(feriado);
    document.getElementById('checkReplanejarDiferenca').checked = Boolean(replanejarDiferenca);
    planoAntigoModal = Number(planoAntigo) || 0;
    producaoModalFonte = { ...producao };
    document.getElementById('containerModelos').innerHTML = '';
    document.getElementById('containerModelosMaster').innerHTML = '';
    const nomesDiario = new Set([...Object.keys(metas || {}), ...Object.keys(producao || {})]);
    nomesDiario.forEach(nome => adicionarLinhaModelo(nome, Number(metas[nome] || 0), Number(producao[nome] || 0), 'diario'));
    if (!nomesDiario.size) adicionarLinhaModelo('', '', '', 'diario');
    Object.entries(metasMaster || {}).forEach(([nome, meta]) => adicionarLinhaModelo(nome, Number(meta || 0), Number(producao[nome] || 0), 'master'));
    if (!Object.keys(metasMaster || {}).length) adicionarLinhaModelo('', '', '', 'master');
    const aviso = document.getElementById('avisoPlanoAntigo');
    if (aviso) aviso.remove();
    if (nomesDiario.size === 0 && planoAntigoModal > 0) {
        const el = document.createElement('div');
        el.id = 'avisoPlanoAntigo'; el.className = 'aviso-plano-antigo';
        el.textContent = `Este dia possui meta antiga de ${planoAntigoModal}. Distribua o valor entre modelos antes de salvar.`;
        document.getElementById('containerModelos').before(el);
    }
    mudarAbaPlano('diario');
    atualizarTotaisModal();
    aplicarSomenteLeituraModais();
}
function fecharModal() { document.getElementById('modalEdicao').classList.remove('mostrar'); }
function mudarAbaPlano(aba) {
    abaPlanoAtual = aba;
    ['diario','master'].forEach(a => {
        document.getElementById('conteudo-' + a).style.display = a === aba ? 'block' : 'none';
        const botao = document.getElementById('aba-' + a);
        botao.classList.toggle('ativa', a === aba);
        botao.setAttribute('aria-selected', String(a === aba));
    });
    atualizarProducaoMaster();
    atualizarTotaisModal();
}
function adicionarLinhaModelo(nome = '', meta = '', produzido = '', aba = abaPlanoAtual) {
    const master = aba === 'master';
    const container = document.getElementById(master ? 'containerModelosMaster' : 'containerModelos');
    const div = document.createElement('div'); div.className = 'linha-modelo';
    const prodValor = master ? (producaoModalFonte[String(nome).trim().toUpperCase()] ?? 0) : produzido;
    div.innerHTML = `
      <input type="text" class="input-nome-modelo" placeholder="Modelo" value="${escaparHtml(nome)}" oninput="atualizarProducaoMaster();atualizarTotaisModal()">
      <input type="number" class="input-meta-modelo" placeholder="Meta" value="${meta}" min="0" step="1" oninput="atualizarTotaisModal()">
      <input type="number" class="input-produzido-modelo" placeholder="Produzido" value="${prodValor}" min="0" step="1" ${master ? 'readonly title="Produção editável apenas no Plano Diário"' : 'oninput="atualizarProducaoMaster();atualizarTotaisModal()"'}>
      <button type="button" class="botao-remover-modelo" onclick="removerLinhaModelo(this)" title="Remover modelo">X</button>`;
    container.appendChild(div);
    atualizarTotaisModal();
}
function removerLinhaModelo(botao) {
    const container = botao.parentElement.parentElement;
    botao.parentElement.remove();
    if (!container.children.length) adicionarLinhaModelo('', '', '', container.id === 'containerModelosMaster' ? 'master' : 'diario');
    atualizarProducaoMaster(); atualizarTotaisModal();
}
function atualizarProducaoMaster() {
    const producaoAtual = {};
    document.querySelectorAll('#containerModelos .linha-modelo').forEach(linha => {
        const nome = linha.querySelector('.input-nome-modelo').value.trim().toUpperCase();
        if (nome) producaoAtual[nome] = Number(linha.querySelector('.input-produzido-modelo').value || 0);
    });
    document.querySelectorAll('#containerModelosMaster .linha-modelo').forEach(linha => {
        const nome = linha.querySelector('.input-nome-modelo').value.trim().toUpperCase();
        linha.querySelector('.input-produzido-modelo').value = nome ? (producaoAtual[nome] ?? 0) : '';
    });
}
function atualizarTotaisModal() {
    const selector = abaPlanoAtual === 'master' ? '#containerModelosMaster' : '#containerModelos';
    let metaTotal = 0, produzidoTotal = 0;
    document.querySelectorAll(selector + ' .linha-modelo').forEach(linha => {
        metaTotal += Number(linha.querySelector('.input-meta-modelo').value || 0);
        produzidoTotal += Number(linha.querySelector('.input-produzido-modelo').value || 0);
    });
    const percentual = metaTotal ? produzidoTotal / metaTotal * 100 : 0;
    const saldo = produzidoTotal - metaTotal;
    document.getElementById('metaTotalModal').innerText = metaTotal;
    document.getElementById('produzidoTotalModal').innerText = produzidoTotal;
    document.getElementById('percentualModal').innerText = percentual.toFixed(1) + '%';
    document.getElementById('percentualModal').style.color = metaTotal <= 0 ? '#555' : percentual >= 90 ? '#4d9703' : '#CB333B';
    const saldoEl = document.getElementById('saldoModal');
    saldoEl.innerText = saldo > 0 ? '+' + saldo : saldo;
    saldoEl.style.color = saldo > 0 ? '#4d9703' : saldo < 0 ? '#CB333B' : '#003865';
}
function coletarPlano(aba) {
    const master = aba === 'master';
    const sel = master ? '#containerModelosMaster' : '#containerModelos';
    const metas = {}, producao = {}, nomes = new Set();
    for (const linha of document.querySelectorAll(sel + ' .linha-modelo')) {
        const inputNome = linha.querySelector('.input-nome-modelo');
        const nome = inputNome.value.trim().toUpperCase();
        const inputMeta = linha.querySelector('.input-meta-modelo');
        const meta = inputMeta.value === '' ? 0 : Number(inputMeta.value);
        const inputProd = linha.querySelector('.input-produzido-modelo');
        const produzido = master ? 0 : (inputProd.value === '' ? 0 : Number(inputProd.value));
        if (!nome && meta === 0 && produzido === 0) continue;
        if (!nome || nomes.has(nome) || !Number.isSafeInteger(meta) || meta < 0 || (!master && (!Number.isSafeInteger(produzido) || produzido < 0))) {
            mudarAbaPlano(aba); inputNome.focus();
            throw Error('Preencha modelos únicos e quantidades inteiras não negativas na aba ' + (master ? 'Master' : 'Diário') + '.');
        }
        nomes.add(nome); metas[nome] = meta;
        if (!master) producao[nome] = produzido;
    }
    return {metas, producao};
}
async function salvarDadosModal() {
    let diario, master;
    try { diario = coletarPlano('diario'); master = coletarPlano('master'); }
    catch (err) { alert(err.message); return; }
    const dadosParaSalvar = { dia: Number(document.getElementById('diaEditadoAtual').value), dados: {
        plano: Object.values(diario.metas).reduce((a,b) => a+b,0),
        metasDiario: diario.metas, producaoDiario: diario.producao, metasMaster: master.metas,
        feriado: document.getElementById('checkFeriado').checked,
        replanejarDiferenca: document.getElementById('checkReplanejarDiferenca').checked
    }};
    const btnSalvar = document.querySelector('#modalEdicao .botao-salvar');
    try {
        btnSalvar.innerText = 'Salvando...'; btnSalvar.disabled = true;
        if (MODO_HISTORICO) {
            await enviarHistorico('atualizarDia', dadosParaSalvar);
            fecharModal(); await carregarDadosHistorico();
            return;
        }
        const response = await fetch(API_BASE + '/atualizarDia', {
            method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ ...dadosParaSalvar, competencia: COMPETENCIA_TELA })
        });
        if (await tratarRecusaCompetencia(response)) return;
        if (!response.ok) throw Error(await response.text());
        fecharModal(); ultimoConteudoTxt = ''; await carregarDados();
    } catch (err) { console.error(err); alert('Erro ao salvar: ' + err.message); }
    finally { btnSalvar.innerText = 'Salvar Alterações'; btnSalvar.disabled = false; }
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
    // Calendário Histórico ocupa a área inteira; o calendário atual fica oculto (não é descarregado).
    const historicoAberto = idTela === 'telaHistorico';
    document.getElementById("telaHistorico").style.display = historicoAberto ? "block" : "none";
    document.querySelector(".container").style.display = historicoAberto ? "none" : "";
    document.querySelector(".barra-migracao-master").style.display = historicoAberto ? "none" : "";
    if (historicoAberto) abrirTelaHistorico();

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

// Cores consistentes para o mesmo modelo em todos os gráficos.
const coresModelosBase = ['#003865','#0990CF','#87D93B','#F5B041','#AF7AC5','#48C9B0','#E74C3C','#FA988D','#C26B14','#176B5B','#5C6BC0','#B04C88','#466D8A','#B97624','#588C30','#9B5751'];
let coresPorModelo = {};
function corModelo(nome) {
    if (!coresPorModelo[nome]) {
        const indice = Object.keys(coresPorModelo).length;
        // Para mais modelos que a paleta, gerar matizes adicionais distintos.
        coresPorModelo[nome] = indice < coresModelosBase.length
            ? coresModelosBase[indice] : `hsl(${(indice * 137.508) % 360}, 68%, 43%)`;
    }
    return coresPorModelo[nome];
}
function corDeContraste(fundo) {
    let rgb;
    if (fundo.startsWith('#')) {
        const hex = fundo.slice(1);
        rgb = [0, 2, 4].map(i => parseInt(hex.substring(i, i + 2), 16));
    } else {
        const mat = fundo.match(/hsl\(([-\d.]+)/);
        // Tons HSL gerados têm luminosidade de 43%: texto branco mantém contraste.
        return mat ? '#ffffff' : '#003865';
    }
    const [r, g, b] = rgb.map(v => {
        const n = v / 255;
        return n <= .04045 ? n / 12.92 : Math.pow((n + .055) / 1.055, 2.4);
    });
    return (0.2126*r + 0.7152*g + 0.0722*b) > .22 ? '#14283e' : '#ffffff';
}
function criarCelula(conteudo, classe, tag = 'td') {
    const el = document.createElement(tag);
    if (classe) el.className = classe;
    el.textContent = conteudo;
    return el;
}
// Plano Master em linha do tempo: uma linha por modelo, do primeiro ao último dia com meta.
function renderizarLinhaTempoModelos(id, mapa) {
    const destino = document.getElementById(id);
    if (!destino) return;
    destino.replaceChildren();
    const faixas = Object.keys(mapa).map(nome => {
        const valores = (mapa[nome] || []).map(q => Number(q || 0));
        const inicio = valores.findIndex(q => q > 0);
        const fim = valores.length - 1 - [...valores].reverse().findIndex(q => q > 0);
        return { nome, inicio, fim, total: valores.reduce((a, b) => a + b, 0) };
    }).filter(f => f.inicio >= 0)
      .sort((a, b) => a.inicio - b.inicio || a.fim - b.fim || a.nome.localeCompare(b.nome, 'pt-BR'));
    if (!faixas.length) {
        destino.appendChild(criarCelula('Nenhum modelo com quantidade registrada neste mês.', 'grade-sem-dados', 'p'));
        return;
    }
    const grade = document.createElement('div');
    grade.className = 'linha-tempo-modelos';
    grade.style.gridTemplateColumns = `minmax(90px, 140px) repeat(${diasDoMes}, minmax(0, 1fr))`;
    grade.appendChild(criarCelula('MODELO', 'lt-cabecalho lt-modelo', 'div'));
    for (let d = 1; d <= diasDoMes; d++) {
        const domingo = diaDaSemana(d, mesAtualIndex, anoAtual) === 'dom';
        grade.appendChild(criarCelula(String(d), 'lt-cabecalho' + (domingo ? ' lt-domingo' : ''), 'div'));
    }
    faixas.forEach((f, i) => {
        const linha = i + 2;
        const nome = criarCelula(f.nome, 'lt-modelo', 'div');
        nome.style.gridRow = linha;
        grade.appendChild(nome);
        const trilho = document.createElement('div');
        trilho.className = 'lt-trilho';
        trilho.style.gridRow = linha;
        trilho.style.gridColumn = `2 / ${diasDoMes + 2}`;
        grade.appendChild(trilho);
        const barra = document.createElement('div');
        barra.className = 'lt-barra' + (f.inicio === f.fim ? ' lt-unico' : '');
        barra.style.gridRow = linha;
        barra.style.gridColumn = `${f.inicio + 2} / ${f.fim + 3}`;
        // Círculos no centro das colunas de início e fim, em qualquer largura de tela.
        barra.style.setProperty('--lt-span', f.fim - f.inicio + 1);
        barra.appendChild(document.createElement('span'));
        barra.title = `${f.nome}: dia ${f.inicio + 1} a ${f.fim + 1} · ${f.total} unidades no Master`;
        grade.appendChild(barra);
    });
    destino.appendChild(grade);
}

function renderizarGradeModelosDia(id, mapa) {
    const destino = document.getElementById(id);
    if (!destino) return;
    destino.replaceChildren();
    const modelos = Object.keys(mapa).filter(nome => (mapa[nome] || []).some(q => Number(q) > 0))
        .sort((a,b) => a.localeCompare(b, 'pt-BR'));
    if (!modelos.length) {
        const aviso = document.createElement('p');
        aviso.className = 'grade-sem-dados';
        aviso.textContent = 'Nenhum modelo com quantidade registrada neste mês.';
        destino.appendChild(aviso);
        return;
    }
    const tabela = document.createElement('table');
    tabela.className = 'tabela-modelos-dia';
    const cabecalho = document.createElement('thead');
    const linhaHead = document.createElement('tr');
    linhaHead.appendChild(criarCelula('MODELO', 'modelo-fixo', 'th'));
    for (let d = 1; d <= diasDoMes; d++) linhaHead.appendChild(criarCelula('DIA ' + d, diaDaSemana(d, mesAtualIndex, anoAtual) === 'dom' ? 'coluna-domingo' : '', 'th'));
    cabecalho.appendChild(linhaHead);
    tabela.appendChild(cabecalho);
    const corpo = document.createElement('tbody');
    modelos.forEach(nome => {
        const linha = document.createElement('tr');
        const titulo = criarCelula('', 'modelo-fixo');
        const marca = document.createElement('span');
        marca.className = 'marcador-modelo';
        marca.style.backgroundColor = corModelo(nome);
        titulo.append(marca, document.createTextNode(nome));
        linha.appendChild(titulo);
        for (let i = 0; i < diasDoMes; i++) {
            const qtd = Number((mapa[nome] || [])[i] || 0);
            const domingo = diaDaSemana(i + 1, mesAtualIndex, anoAtual) === 'dom';
            const celula = criarCelula(qtd > 0 ? String(qtd) : '', domingo ? 'coluna-domingo' : (qtd > 0 ? 'celula-ativa' : 'celula-vazia'));
            if (qtd > 0) {
                celula.style.backgroundColor = corModelo(nome);
                celula.style.color = corDeContraste(corModelo(nome));
                celula.title = `${nome} — Dia ${i+1}: ${qtd} unidades`;
            }
            linha.appendChild(celula);
        }
        corpo.appendChild(linha);
    });
    tabela.appendChild(corpo);
    destino.appendChild(tabela);
}
function renderizarResumoModelos(totais) {
    const todosModelos = [...new Set([...Object.keys(totais), ...Object.keys(globalTotaisMasterPorModelo)])];
    const modelosOrdenados = todosModelos.sort((a,b) => Number(totais[b] || 0) - Number(totais[a] || 0) || a.localeCompare(b));
    // Atribuição de cores a todos os modelos, inclusive aqueles sem produção.
    modelosOrdenados.forEach(nome => corModelo(nome));
    const diasProduzidos = globalDadosGerais.filter(v => v > 0).length;
    const somaTotal = globalDadosGerais.reduce((a,b) => a+b, 0);
    const somaMaster = Object.values(globalTotaisMasterPorModelo).reduce((a,b) => a+Number(b || 0), 0);
    document.getElementById('kpiMediaDiaria').innerText = diasProduzidos ? (somaTotal/diasProduzidos).toFixed(0) + ' unid' : '0';
    let diasNaMeta = 0;
    globalDadosGerais.forEach((v, i) => { if (globalMetasDiarias[i] > 0 && v >= globalMetasDiarias[i]) diasNaMeta++; });
    document.getElementById('kpiDiasMeta').innerText = diasNaMeta + (diasNaMeta === 1 ? ' dia' : ' dias');
    const maxDiaVal = Math.max(0, ...globalDadosGerais);
    const diaRecordeIndex = globalDadosGerais.indexOf(maxDiaVal);
    document.getElementById('kpiMelhorDia').innerText = maxDiaVal > 0 ? `${globalLabelsDias[diaRecordeIndex]} (${maxDiaVal})` : '-';

    const lista = document.getElementById('listaFiltroModelos');
    lista.replaceChildren();
    const cab = document.createElement('div');
    cab.className = 'cabecalho-resumo-modelos';
    ['Modelo','Produzido','Master Σ','Dif.'].forEach((v,i) => {
        const c = criarCelula(v, i ? 'col-valor' : '', 'div');
        cab.appendChild(c);
    });
    lista.appendChild(cab);
    function adicionarLinha(nome, produzido, master, todos = false) {
        const diferenca = produzido - master;
        const item = document.createElement('div');
        item.className = 'item-filtro' + (todos ? ' ativo btn-todos' : '');
        item.setAttribute('role','button');
        item.tabIndex = 0;
        const esquerda = document.createElement('div');
        esquerda.className = 'col-modelo';
        if (todos) esquerda.textContent = '🏍️ Todos os Modelos';
        else {
            const marcador = document.createElement('span');
            marcador.className = 'marcador-modelo';
            marcador.style.backgroundColor = corModelo(nome);
            esquerda.append(marcador, document.createTextNode(nome));
        }
        item.appendChild(esquerda);
        item.appendChild(criarCelula(String(produzido), 'col-valor', 'div'));
        item.appendChild(criarCelula(String(master), 'col-valor', 'div'));
        item.appendChild(criarCelula((diferenca > 0 ? '+' : '') + diferenca,
            'col-dif ' + (diferenca > 0 ? 'positivo' : diferenca < 0 ? 'negativo' : 'neutro'), 'div'));
        const selecionar = () => filtrarGrafico(todos ? 'TODOS' : nome, item);
        item.addEventListener('click', selecionar);
        item.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); selecionar(); } });
        return item;
    }
    lista.appendChild(adicionarLinha('', somaTotal, somaMaster, true));
    const grade = document.createElement('div');
    grade.id = 'gridDosModelos';
    modelosOrdenados.forEach(nome => grade.appendChild(adicionarLinha(nome, Number(totais[nome] || 0), Number(globalTotaisMasterPorModelo[nome] || 0))));
    lista.appendChild(grade);

    const nomesPizza = modelosOrdenados.filter(nome => Number(totais[nome] || 0) > 0);
    const valoresPizza = nomesPizza.map(nome => Number(totais[nome]));
    const ctxPizza = document.getElementById('graficoPizza').getContext('2d');
    if (chartPizza) chartPizza.destroy();
    Chart.register(ChartDataLabels);
    chartPizza = new Chart(ctxPizza, {
        type: 'doughnut',
        data: { labels: nomesPizza, datasets: [{data: valoresPizza, backgroundColor: nomesPizza.map(corModelo), borderColor:'#ffffff', borderWidth:2}] },
        options: {
            responsive:true, maintainAspectRatio:false, cutout:'43%', layout:{padding:8},
            plugins: {
                legend:{position:'right', labels:{boxWidth:13, font:{size:10}}},
                datalabels: {
                    anchor:'center', align:'center', offset:0, clamp:true, clip:true,
                    color: ctx => corDeContraste(ctx.dataset.backgroundColor[ctx.dataIndex]),
                    font:{weight:'bold',size:11},
                    formatter:(v,ctx) => {
                        const total = ctx.dataset.data.reduce((s,n)=>s+Number(n || 0),0);
                        const pct = total ? v*100/total : 0;
                        return pct >= 5 ? pct.toFixed(1)+'%' : null;
                    }
                }
            }
        }
    });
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

    document.querySelectorAll('.item-filtro').forEach(el => el.classList.remove('ativo'));
    
    if (elementoClicado) {
        elementoClicado.classList.add('ativo');
    }

    let dadosParaGrafico = [];
    if (nomeModelo === 'TODOS') {
        dadosParaGrafico = globalDadosGerais;
    } else {
        dadosParaGrafico = globalDadosPorModelo[nomeModelo];
    }

    if (!dadosParaGrafico) {
        dadosParaGrafico = new Array(globalLabelsDias.length).fill(0);
    }

    desenharGraficoLinha(nomeModelo, dadosParaGrafico);
}
// ============================================================
// CÓPIA MANUAL DE TODAS AS METAS MASTER PARA O PLANO DIÁRIO
// ============================================================
let migracaoMasterEmAndamento = false;
function abrirMigracaoMaster() {
    document.getElementById('inputConfirmarMigracaoMaster').value = '';
    document.getElementById('statusMigracaoMaster').textContent = '';
    document.getElementById('modalMigracaoMaster').classList.add('mostrar');
    validarConfirmacaoMigracaoMaster();
    document.getElementById('inputConfirmarMigracaoMaster').focus();
}
function fecharMigracaoMaster() {
    if (migracaoMasterEmAndamento) return;
    document.getElementById('modalMigracaoMaster').classList.remove('mostrar');
}
function validarConfirmacaoMigracaoMaster() {
    document.getElementById('btnExecutarMigracaoMaster').disabled = migracaoMasterEmAndamento || document.getElementById('inputConfirmarMigracaoMaster').value !== 'CONFIRMAR';
}
async function executarMigracaoMaster() {
    if (migracaoMasterEmAndamento || document.getElementById('inputConfirmarMigracaoMaster').value !== 'CONFIRMAR') return;
    migracaoMasterEmAndamento = true;
    const botao = document.getElementById('btnExecutarMigracaoMaster');
    const status = document.getElementById('statusMigracaoMaster');
    botao.disabled = true;
    botao.textContent = 'Migrando...';
    status.textContent = 'Aguarde a confirmação do servidor...';
    try {
        let resultado;
        if (MODO_HISTORICO) {
            resultado = await enviarHistorico('migrarMasterParaDiario', {confirmacao: 'CONFIRMAR'});
        } else {
            const resposta = await fetch(API_BASE + '/migrarMasterParaDiario', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({confirmacao: 'CONFIRMAR', competencia: COMPETENCIA_TELA})
            });
            resultado = await resposta.json();
            if (!resposta.ok || !resultado.ok) throw new Error(resultado.erro || 'Falha na migração.');
        }
        status.textContent = '';
        alert(`Migração concluída: ${resultado.diasAtualizados} dias atualizados. As produções foram preservadas.`);
        document.getElementById('modalMigracaoMaster').classList.remove('mostrar');
        ultimoConteudoTxt = '';
        ultimoMinuto = -1;
        await carregarDados();
    } catch (erro) {
        console.error('Migração Master → Diário:', erro);
        status.textContent = 'Não foi possível migrar: ' + erro.message;
    } finally {
        migracaoMasterEmAndamento = false;
        botao.textContent = 'Confirmar migração';
        validarConfirmacaoMigracaoMaster();
    }
}

// ============================================================
// CALENDÁRIO HISTÓRICO (somente com ?historico=1, dentro do iframe)
// Lê/grava apenas database\backup\producaoDiaria_MM_AAAA.txt pelos endpoints /historico/*.
// ============================================================

function lerPeriodoHistoricoDaUrl() {
    const p = new URLSearchParams(location.search);
    const mm = p.get('mes') || '', aaaa = p.get('ano') || '';
    if (!/^(0[1-9]|1[0-2])$/.test(mm) || !/^20\d{2}$/.test(aaaa)) return null;
    return { mes: Number(mm), ano: Number(aaaa), mm, aaaa };
}
function lerSessao(chave) { try { return sessionStorage.getItem(chave); } catch (e) { return null; } }
function gravarSessao(chave, valor) { try { if (valor === null) sessionStorage.removeItem(chave); else sessionStorage.setItem(chave, valor); } catch (e) { /* armazenamento indisponível */ } }

// Tela principal: cria o iframe só no primeiro acesso e o mantém vivo (seleção preservada).
function abrirTelaHistorico() {
    if (MODO_HISTORICO) return;
    const frame = document.getElementById('frameHistorico');
    if (!frame.getAttribute('src')) frame.src = location.pathname + '?historico=1';
}

function mostrarStatusHistorico(tipo, texto) {
    const el = document.getElementById('historicoStatus');
    el.className = 'historico-status ' + tipo;
    el.textContent = texto;
}

async function iniciarModoHistorico() {
    document.body.classList.add('modo-historico', 'historico-somente-leitura');
    document.getElementById('barraHistorico').hidden = false;
    document.getElementById('textoEscopoMigracao').textContent = periodoHistorico
        ? `do período histórico ${meses[mesAtualIndex]}/${anoAtual} (somente no arquivo de backup)` : 'do período histórico';
    document.getElementById('ultimaAtualizacao').innerText = '';
    mostrarStatusHistorico('info', 'Carregando períodos disponíveis...');
    try {
        const r = await fetch(API_BASE + '/historico/meses', { cache: 'no-store' });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.ok) throw Error(j.erro || 'HTTP ' + r.status);
        historicoPeriodos = j.periodos || [];
    } catch (e) {
        mostrarStatusHistorico('erro', 'Não foi possível listar os períodos históricos: ' + e.message);
        return;
    }
    if (!historicoPeriodos.length) { mostrarStatusHistorico('erro', 'Nenhum backup mensal encontrado.'); return; }
    if (!periodoHistorico) {
        const salvo = lerSessao(CHAVE_PERIODO_HISTORICO);
        const alvo = historicoPeriodos.find(p => p.chave === salvo) || historicoPeriodos[0];
        navegarPeriodoHistorico(alvo.mes, alvo.ano);
        return;
    }
    preencherSeletoresHistorico();
    gravarSessao(CHAVE_PERIODO_HISTORICO, COMPETENCIA_TELA);
    await carregarDadosHistorico();
}

function preencherSeletoresHistorico() {
    const selAno = document.getElementById('selectAnoHistorico');
    const anos = [...new Set(historicoPeriodos.map(p => p.ano))];
    if (!anos.includes(periodoHistorico.aaaa)) anos.unshift(periodoHistorico.aaaa);
    selAno.replaceChildren(...anos.map(a => new Option(a, a)));
    selAno.value = periodoHistorico.aaaa;
    atualizarMesesHistorico();
}
function atualizarMesesHistorico() {
    const ano = document.getElementById('selectAnoHistorico').value;
    const selMes = document.getElementById('selectMesHistorico');
    const disponiveis = historicoPeriodos.filter(p => p.ano === ano).map(p => p.mes);
    selMes.replaceChildren(...meses.map((nome, i) => {
        const mm = String(i + 1).padStart(2, '0');
        const op = new Option(nome.charAt(0) + nome.slice(1).toLowerCase(), mm);
        op.disabled = !disponiveis.includes(mm) && !(periodoHistorico.aaaa === ano && periodoHistorico.mm === mm);
        return op;
    }));
    selMes.value = periodoHistorico.aaaa === ano ? periodoHistorico.mm : disponiveis[0];
}
function selecionarPeriodoHistorico() {
    if (historicoGravando) return;
    const mm = document.getElementById('selectMesHistorico').value;
    const aaaa = document.getElementById('selectAnoHistorico').value;
    if (!mm || (mm === periodoHistorico.mm && aaaa === periodoHistorico.aaaa)) return;
    navegarPeriodoHistorico(mm, aaaa);
}
// Nova instância da página por período: respostas pendentes do período anterior são descartadas.
function navegarPeriodoHistorico(mm, aaaa) {
    gravarSessao(CHAVE_PERIODO_HISTORICO, `${mm}_${aaaa}`);
    location.replace(`${location.pathname}?historico=1&mes=${mm}&ano=${aaaa}`);
}
function mudarTelaHistorico(idTela) {
    mudarTela(idTela);
    document.getElementById('abaHistCalendario').classList.toggle('ativa', idTela === 'telaDashboard');
    document.getElementById('abaHistModelos').classList.toggle('ativa', idTela === 'telaModelos');
}

async function carregarDadosHistorico() {
    if (!periodoHistorico) return;
    const alvo = COMPETENCIA_TELA;
    try {
        const r = await fetch(`${API_BASE}/historico/dados?mes=${periodoHistorico.mm}&ano=${periodoHistorico.aaaa}`, { cache: 'no-store' });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.ok) throw Error(j.erro || 'HTTP ' + r.status);
        if (`${j.mes}_${j.ano}` !== alvo) return; // resposta de outro período: ignorada
        historicoVersao = j.versao;
        historicoEditavel = j.editavel === true;
        metaMensalPrometida = Number(j.dados.metaMensalPrometida || 0);
        montarCalendario(j.dados);
        const data = new Date(j.atualizadoEm);
        document.getElementById('ultimaAtualizacao').innerText =
            `Última alteração do backup: ${data.toLocaleDateString('pt-BR')} ${data.toLocaleTimeString('pt-BR')}h`;
        document.getElementById('historicoArquivo').textContent = 'backup\\' + j.arquivo;
        if (historicoEditavel) mostrarStatusHistorico('edicao', `✎ Editando período histórico ${meses[mesAtualIndex]}/${anoAtual}: alterações gravadas somente em backup\\${j.arquivo}.`);
        else mostrarStatusHistorico('leitura', '🔒 Somente leitura: ' + (j.motivoSomenteLeitura || 'edição indisponível.'));
    } catch (e) {
        historicoVersao = null;
        historicoEditavel = false;
        document.getElementById('calendar').innerHTML = '';
        mostrarStatusHistorico('erro', `Não foi possível carregar ${meses[mesAtualIndex]}/${anoAtual}: ${e.message} Nenhum banco foi modificado.`);
    }
    document.body.classList.toggle('historico-somente-leitura', !historicoEditavel);
}

async function enviarHistorico(rota, corpo) {
    if (!periodoHistorico || !historicoVersao) throw Error('Período histórico não carregado.');
    if (!historicoEditavel) throw Error('Este período está em modo somente leitura.');
    let token = lerSessao(CHAVE_TOKEN_HISTORICO);
    if (!token) token = prompt('Informe a chave de edição do Calendário Histórico:');
    if (!token) throw Error('Operação cancelada: chave de edição não informada.');
    historicoGravando = true;
    document.querySelectorAll('#barraHistorico select').forEach(s => { s.disabled = true; });
    try {
        const r = await fetch(`${API_BASE}/historico/${rota}`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...corpo, mes: periodoHistorico.mm, ano: periodoHistorico.aaaa, versao: historicoVersao, token })
        });
        const j = await r.json().catch(() => ({}));
        if (r.status === 401) gravarSessao(CHAVE_TOKEN_HISTORICO, null);
        if (r.status === 409) {
            await carregarDadosHistorico();
            throw Error((j.erro || 'Conflito de versão.') + ' Os dados foram recarregados; revise e repita a alteração.');
        }
        if (!r.ok || !j.ok) throw Error(j.erro || 'HTTP ' + r.status);
        gravarSessao(CHAVE_TOKEN_HISTORICO, token);
        historicoVersao = j.versao;
        return j;
    } finally {
        historicoGravando = false;
        document.querySelectorAll('#barraHistorico select').forEach(s => { s.disabled = false; });
    }
}

// Período histórico sem permissão de edição: modais abrem apenas para consulta.
function aplicarSomenteLeituraModais() {
    const bloquear = MODO_HISTORICO && !historicoEditavel;
    document.querySelectorAll('#modalEdicao input, #modalMetaMensal input').forEach(el => { el.disabled = bloquear; });
}
