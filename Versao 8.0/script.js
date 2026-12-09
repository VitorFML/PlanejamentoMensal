
const agora = new Date();
let Percentual = 0
let PercentualMeta = 0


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
    `${meses[mesAtualIndex]} ${anoAtual} - PRODUTIVIDADE`;


const diasDoMes = new Date(anoAtual, mesAtualIndex + 1, 0).getDate();



let ultimoConteudoTxt = "";
let ultimoMinuto = -1;

async function carregarDados() {
    try {
        const response = await fetch("http://127.0.0.1:1880/getQty", {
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


    for (let dia = 1; dia <= diasDoMes; dia++) {
        // 1. Descobre qual é o dia da semana logo no começo
        const semanaDay = diaDaSemana(dia, mesAtualIndex, anoAtual);

        // 2. Se for domingo ('dom'), pula tudo e vai para o próximo dia
        if (semanaDay === 'dom') {
            continue;
        }

        const dadosDia = dados[dia] ?? {};
        const plano = dadosDia.plano ?? 0;

        let produzidoDia = 0;
        let modelosArr = [];

        if (dadosDia.producao && typeof dadosDia.producao === 'object') {
            for (const [nomeModelo, qtd] of Object.entries(dadosDia.producao)) {
                let quantidade = Number(qtd);
                produzidoDia += quantidade;
                modelosArr.push(`<span><b>${nomeModelo}:</b> ${quantidade}</span>`);
                if (!totaisPorModelo[nomeModelo]) totaisPorModelo[nomeModelo] = 0;
                totaisPorModelo[nomeModelo] += quantidade;
            }
        } else {
            produzidoDia = dadosDia.produzido ?? 0;
            if (dadosDia.modelo && dadosDia.modelo !== "-") {
                modelosArr.push(`<span>${dadosDia.modelo}</span>`);
            }
        }

        let htmlModelos = modelosArr.length > 0 ? modelosArr.join('') : "";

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
        dayDiv.onclick = () => abrirModal(dia, plano, dadosDia.producao);
        //

        dayDiv.style.display = "flex";
        dayDiv.style.flexDirection = "column";
        dayDiv.style.justifyContent = "space-between";

        if (dia <= diaHoje) {
            planoAteAgora = Number(plano) + Number(planoAteAgora);
        }

        if (diaHoje === dia) {
            dayDiv.style.borderLeft = "15px solid #0990CF";
        } else if (dia > diaHoje && plano > 0) {
            dayDiv.style.borderLeft = "15px solid rgb(250, 243, 38)";
        } else if (plano > 0) {
            if (produzidoDia >= 0.9 * plano) {
                dayDiv.style.borderLeft = "15px solid #8ee13a";
            } else if (produzidoDia > 0) {
                dayDiv.style.borderLeft = "15px solid #CB333B";
            } else {
                dayDiv.style.borderLeft = "15px solid #CB333B";
            }
        }


        dayDiv.innerHTML = `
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

    document.getElementById("totalGeral").innerText = `${totalProduzido} / ${totalPlano}`;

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
        let metaDesteDia = Number(dadosDiaGrafico.plano || 0);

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

function recarregarPagina() {
    location.reload();
}

async function pegarUltimaModificacao() {
    try {
        const response = await fetch('http://127.0.0.1:1880/getAtt');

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
function abrirModal(dia, plano, producao) {
    // 1. Mostra o modal na tela
    document.getElementById("modalEdicao").classList.add("mostrar");

    // 2. Preenche os títulos e campos invisíveis com o dia correto
    document.getElementById("tituloModalDia").innerText = `Editar Dia ${dia}`;
    document.getElementById("diaEditadoAtual").value = dia;

    // 3. Preenche a meta (plano)
    document.getElementById("inputPlano").value = plano;

    // 4. Limpa a lista de modelos anterior para não acumular
    const container = document.getElementById("containerModelos");
    container.innerHTML = "";

    // 5. Verifica se já existem modelos produzidos neste dia
    if (producao && Object.keys(producao).length > 0) {
        // Se tem, cria uma linha para cada modelo existente
        for (const [nome, qtd] of Object.entries(producao)) {
            adicionarLinhaModelo(nome, qtd);
        }
    } else {
        // Se o dia estiver vazio, deixa apenas uma linha em branco pronta para uso
        adicionarLinhaModelo();
    }
}

function fecharModal() {
    document.getElementById("modalEdicao").classList.remove("mostrar");
}

function adicionarLinhaModelo(nome = "", qtd = "") {
    const container = document.getElementById("containerModelos");
    const div = document.createElement("div");
    div.classList.add("linha-modelo");

    // Cria os inputs de Texto (Nome) e Número (Quantidade), e o botão de excluir
    div.innerHTML = `
        <input type="text" class="input-nome-modelo" placeholder="Nome" value="${nome}">
        <input type="number" class="input-qtd-modelo" placeholder="Qtd" value="${qtd}" min="0">
        <button class="botao-remover-modelo" onclick="removerLinhaModelo(this)" title="Remover modelo">X</button>
    `;
    container.appendChild(div);
}

function removerLinhaModelo(botao) {
    // Pega o elemento 'pai' do botão (a div da linha) e a remove da tela
    botao.parentElement.remove();
}

async function salvarDadosModal() {
    // 1. Pega os valores base do modal
    const dia = document.getElementById("diaEditadoAtual").value;
    const plano = document.getElementById("inputPlano").value;

    // 2. Prepara um objeto vazio para a nova produção
    let producaoAtualizada = {};

    // 3. Busca todas as linhas de modelos que o usuário adicionou
    const container = document.getElementById("containerModelos");
    const linhas = container.getElementsByClassName("linha-modelo");

    // 4. Varre cada linha lendo o que foi digitado
    for (let linha of linhas) {
        const nome = linha.querySelector(".input-nome-modelo").value.trim().toUpperCase();
        const qtd = linha.querySelector(".input-qtd-modelo").value;

        if (nome !== "" && qtd !== "") {
            producaoAtualizada[nome] = Number(qtd);
        }
    }

    // 5. Monta o pacote final no formato exato
    const dadosParaSalvar = {
        dia: dia,
        dados: {
            plano: Number(plano),
            producao: producaoAtualizada
        }
    };

    // --- NOVA PARTE: ENVIANDO PARA O NODE-RED ---
    try {
        // Muda o texto do botão para indicar que está salvando
        const btnSalvar = document.querySelector(".botao-salvar");
        btnSalvar.innerText = "Salvando...";
        btnSalvar.disabled = true;

        const response = await fetch("http://127.0.0.1:1880/atualizarDia", {
            method: "POST", // Método para ENVIAR dados
            headers: {
                "Content-Type": "application/json" // Avisa o Node-RED que estamos mandando um JSON
            },
            body: JSON.stringify(dadosParaSalvar) // Transforma o objeto JavaScript em texto para viajar pela rede
        });

        if (response.ok) {
            // Se o Node-RED responder com sucesso (Status 200)
            fecharModal(); // Fecha a janelinha
            carregarDados(); // Recarrega o painel instantaneamente com os dados novos
        } else {
            alert("Erro ao salvar os dados. Verifique a conexão com o Node-RED.");
        }

    } catch (erro) {
        console.error("Erro na requisição POST:", erro);
        alert("Erro de comunicação com o servidor.");
    } finally {
        // Restaura o botão ao estado normal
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