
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
const totalPraProduzir = 8000;


document.getElementById("mes").innerText =
    `${meses[mesAtualIndex]} ${anoAtual} - PRODUTIVIDADE`;


const diasDoMes = new Date(anoAtual, mesAtualIndex + 1, 0).getDate();



let ultimoConteudoTxt = "";



async function carregarDados() {
    try {
        const response = await fetch("http://127.0.0.1:1880/getQty", {
            cache: "no-store"
        });

        PercentualMeta = 0
        const texto = await response.text();


        if (texto === ultimoConteudoTxt) return;

        ultimoConteudoTxt = texto;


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

    for (let dia = 1; dia <= diasDoMes; dia++) {
        const produzido = dados[dia]?.produzido ?? 0;
        const plano = dados[dia]?.plano ?? 0;
        const modelo = dados[dia]?.modelo ?? "-";

        totalProduzido += produzido;
        totalPlano += plano;

        let textoPercentualDia = "";
        let corTextoPercentual = "#00000000";

        if (plano > 0) {
            let valorPerc = (produzido / plano) * 100;
            textoPercentualDia = " - "+valorPerc.toFixed(0) + "%";

            if (valorPerc > 0 && valorPerc <= 89) {
                corTextoPercentual = "#CB333B";
            } else if (valorPerc >= 90){
                corTextoPercentual = "#4d9703";
            }
        }

        const dayDiv = document.createElement("div");
        dayDiv.classList.add("day");

        if (dia <= diaHoje) {
            planoAteAgora = Number(plano) + Number(planoAteAgora);
        }

        if (diaHoje === dia) {
            dayDiv.style.borderLeft = "15px solid #0990CF";
        } else if (dia > diaHoje && plano > 0) {
            dayDiv.style.borderLeft = "15px solid rgb(250, 243, 38)";
        } else if (plano > 0) {
            if (produzido >= 0.9 * plano) {
                dayDiv.style.borderLeft = "15px solid #8ee13a";
            } else if (produzido > 0) {
                dayDiv.style.borderLeft = "15px solid #CB333B";
            } else {
                dayDiv.style.borderLeft = "15px solid #CB333B";
            }
        }

        const semanaDay = diaDaSemana(dia, mesAtualIndex, anoAtual);

        dayDiv.innerHTML = `
            <div class="day-number">Dia ${dia} ${semanaDay}</div>

            <div class="prod">
                <strong>${produzido}</strong> / ${plano}
            </div>

            <div class="modelo">
                <strong id = "modeloMotoProd">${modelo}<i id="textoPercentualDia" style ="color: ${corTextoPercentual}":>${textoPercentualDia}</i> </strong>
            </div>
        `;

        calendar.appendChild(dayDiv);
    }

    document.getElementById("totalGeral").innerText = `${totalProduzido} / ${totalPraProduzir}`;

    Percentual = 100 * (totalProduzido / totalPraProduzir);

    if (planoAteAgora > 0) {
        PercentualMeta = 100 * (planoAteAgora / totalPraProduzir);
    } else {
        PercentualMeta = 0;
    }

    const percentualColor = document.getElementById("totalPercentual");

    if (planoAteAgora > 0 && (totalProduzido / planoAteAgora < 0.9)) {
        percentualColor.style.color = "#CB333B";
    }

    if (planoAteAgora > 0 && (totalProduzido / planoAteAgora >= 0.9)) {
        percentualColor.style.color = "#8ee13a";
    }

    Percentual = Percentual.toFixed(1) + "%";
    PercentualMeta = PercentualMeta.toFixed(1) + "%";

    document.getElementById("totalPercentual").innerText = `${Percentual}`;
    document.getElementById("totalPercentualEsperado").innerText = `${PercentualMeta}`;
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