// ================== DATA DO SISTEMA ==================
const agora = new Date();

const meses = [
    "JANEIRO", "FEVEREIRO", "MARÇO", "ABRIL",
    "MAIO", "JUNHO", "JULHO", "AGOSTO",
    "SETEMBRO", "OUTUBRO", "NOVEMBRO", "DEZEMBRO"
];

const mesAtualIndex = agora.getMonth();
const anoAtual = agora.getFullYear();
const diaHoje = agora.getDate()


// Nome do mês no topo
document.getElementById("mes").innerText =
    `${meses[mesAtualIndex]} ${anoAtual} - PRODUTIVIDADE`;

// Quantidade de dias do mês atual
const diasDoMes = new Date(anoAtual, mesAtualIndex + 1, 0).getDate();


// ================== CONTROLE DE ALTERAÇÃO ==================
let ultimoConteudoTxt = "";


// ================== CARREGA DADOS ==================
async function carregarDados() {
    try {
        const response = await fetch("http://127.0.0.1:1880/getQty", {
            cache: "no-store"
        });

        const texto = await response.text();

        // Se não mudou, não faz nada
        if (texto === ultimoConteudoTxt) return;

        ultimoConteudoTxt = texto;

        // Converte TXT para objeto JS
        let objetoTexto = "{\n" + texto + "\n}";
        objetoTexto = objetoTexto.replace(/,\s*}/g, "\n}");

        const dados = eval("(" + objetoTexto + ")");

        montarCalendario(dados);

    } catch (erro) {
        console.error("Erro ao atualizar dados:", erro);
    }
}


// ================== MONTA CALENDÁRIO ==================
function montarCalendario(dados) {

    const calendar = document.getElementById("calendar");
    calendar.innerHTML = "";

    let totalProduzido = 0;
    let totalPlano = 0;

    for (let dia = 1; dia <= diasDoMes; dia++) {

        const produzido = dados[dia]?.produzido ?? 0;
        const plano = dados[dia]?.plano ?? 0;

        totalProduzido += produzido;
        totalPlano += plano;

        const dayDiv = document.createElement("div");
        dayDiv.classList.add("day");

        if(diaHoje == dia){
            dayDiv.style.borderLeft = "15px solid #009dff";
        }

        else if(dia>diaHoje && plano>0){
            dayDiv.style.borderLeft = "15px solid #eeff00";
       
        }else if (plano > 0) {
    
            if (produzido >= 0.9*plano) {
                dayDiv.style.borderLeft = "15px solid #2ECC71";
            } else if (produzido > 0) {
                dayDiv.style.borderLeft = "15px solid #f42020";
            } else {
                dayDiv.style.borderLeft = "15px solid #ff0000";
            }
    }

      //  let semanaDay = diaDaSemanaPorPartes(anoAtual,mesAtualIndex,dia);

        dayDiv.innerHTML = `
            <div class="day-number">Dia ${dia}</div>
            <div class="prod">
                <strong>${produzido}</strong> / ${plano}
            </div>
        `;

        calendar.appendChild(dayDiv);
    }

    document.getElementById("totalGeral").innerText =
        `${totalProduzido} / ${8000}`;
}


// ================== INICIALIZA + AUTO UPDATE ==================
carregarDados();

// verifica a cada 5 segundos
setInterval(carregarDados, 5000);
