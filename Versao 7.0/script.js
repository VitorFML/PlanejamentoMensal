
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
                } else if (valorPerc >= 90){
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
}

function planoAteAgoravalidation()
{
    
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