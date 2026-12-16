const { injectBrowserDialogs } = require("./browserDialogs");
const QRCode = require("qrcode");

function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function formatPrice(cents) {
    return `R$ ${(Number(cents || 0) / 100).toFixed(2).replace(".", ",")}`;
}

function formatDate(value) {
    const date = new Date(Number(value) || value);
    return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("pt-BR");
}

function qrDataUrl(value) {
    const qr = QRCode.create(String(value || ""), {
        errorCorrectionLevel: "M"
    });
    const size = qr.modules.size;
    const cells = [];
    for (let row = 0; row < size; row++) {
        for (let column = 0; column < size; column++) {
            if (qr.modules.get(row, column)) {
                cells.push(`<rect x="${column}" y="${row}" width="1" height="1"/>`);
            }
        }
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 ${size + 4} ${size + 4}" shape-rendering="crispEdges"><rect x="-2" y="-2" width="${size + 4}" height="${size + 4}" fill="#fff"/><g fill="#000">${cells.join("")}</g></svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function durationLabel(plan) {
    if (plan.permanent) return "Permanente";
    return `Por ${escapeHtml(require("./vipHelper").formatDurationText(plan.durationMs))}`;
}

function statusLabel(status) {
    return ({
        pending: "Aguardando envio do Pix",
        creating_payment: "Gerando Pix",
        payment_error: "Falha ao gerar Pix",
        awaiting_payment: "Aguardando pagamento",
        approved: "Aprovado",
        rejected: "Recusado/cancelado",
        expired: "Expirado"
    })[status] || escapeHtml(status);
}

function pageStyles() {
    return `
      :root{color-scheme:dark;font-family:Inter,Segoe UI,Arial,sans-serif;background:#090d18;color:#f5f7fb;--line:#ffffff1a;--muted:#aab5ca;--accent:#d9bd79}
      *{box-sizing:border-box}body{margin:0;min-height:100vh;padding:20px;background:radial-gradient(ellipse at 50% 0,#26314c 0,transparent 48%),linear-gradient(145deg,#090d16,#111324 75%,#171125)}
      button,input,textarea,select{font:inherit}.page{width:min(1060px,100%);margin:0 auto;padding-bottom:50px}
      .topbar{display:flex;justify-content:space-between;gap:12px;padding:12px 0 18px;border-bottom:1px solid var(--line);color:var(--muted);font-size:12px}.topbar a{color:#c6beff;text-decoration:none;font-weight:800}
      .hero,.panel{margin-top:20px;padding:24px;border:1px solid var(--line);border-radius:20px;background:linear-gradient(145deg,#171e2d,#111722);box-shadow:0 16px 42px #05081055}
      .hero{text-align:center;background:radial-gradient(ellipse at 50% 0,#eacb7f18,transparent 60%),linear-gradient(145deg,#171e2d,#111722)}.hero h1,.panel h1{margin:9px 0;font-size:clamp(25px,4vw,36px)}.hero p,.panel>p{color:var(--muted);font-size:13px;line-height:1.65}.eyebrow{color:#f2d594;font-size:11px;font-weight:900;letter-spacing:.18em}
      .vip-status{display:inline-flex;align-items:center;gap:10px;margin-top:12px;padding:12px 16px;border:1px solid #f6c46a35;border-radius:999px;background:#f6c46a10;color:#ffdc91;font-weight:800}
      .cards,.records{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:13px;margin-top:18px}.plan-card,.record-card{padding:17px;border:1px solid var(--line);border-radius:15px;background:#ffffff05}.plan-card h2{margin:0 0 8px;font-size:17px}.plan-card p,.record-card p{color:var(--muted);font-size:12px;line-height:1.65}.price{display:block;margin:10px 0;color:#ffdc91;font-size:21px;font-weight:900}
      form{display:grid;gap:11px;margin:14px 0}.form-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.form-grid .full,.form-grid button,.form-grid .feedback{grid-column:1/-1}
      label{display:grid;gap:6px;color:#cbd3e5;font-size:12px;font-weight:750}input,textarea,select{width:100%;min-height:42px;padding:10px 12px;border:1px solid #39445d;border-radius:10px;background:#0d1320;color:#fff}textarea{resize:vertical;line-height:1.55}.small{color:var(--muted);font-size:11px;line-height:1.5}
      button,.button{min-height:40px;padding:10px 14px;border:1px solid #9e91ff66;border-radius:10px;background:#8877ff24;color:#e2deff;font-size:12px;font-weight:850;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;justify-content:center;gap:7px}
      button:hover,.button:hover{background:#8877ff3a}button:disabled{opacity:.5;cursor:wait}.primary{border-color:#eacb7f66;background:#eacb7f1a;color:#ffe4a8}.danger{border-color:#ff829166;background:#f65b6c1a;color:#ffc2c8}
      .actions{display:flex;flex-wrap:wrap;gap:8px}.status{display:inline-flex;padding:5px 9px;border:1px solid var(--line);border-radius:999px;color:#cbd3e5;font-size:11px}.status.pending{color:#ffd47d}.record-card header{display:flex;justify-content:space-between;gap:10px;align-items:center}.record-card strong{font-size:13px}
      .qr{display:grid;place-items:center;margin:14px 0;padding:12px;border:1px solid var(--line);border-radius:14px;background:#fff}.qr img{display:block;width:min(230px,100%);height:auto}
      .notice,.error{padding:13px 15px;border:1px solid #f3c7683a;border-radius:12px;background:#f3c7680b;color:#e8d7a7;font-size:12px;line-height:1.6}.error{border-color:#ff829166;background:#f65b6c12;color:#ffabb5}
      .feedback{min-height:20px;color:#9cf0cf;font-size:12px;line-height:1.5}.feedback.error{color:#ff9caa}.empty{padding:18px;border:1px dashed #ffffff2a;border-radius:12px;color:var(--muted);text-align:center}.duration-field[hidden]{display:none}
      .vip-user-list{display:grid;gap:10px}.vip-user{padding:13px;border:1px solid var(--line);border-radius:12px;background:#ffffff04}.vip-user code{overflow-wrap:anywhere;color:#c9c1ff}.vip-user small{display:block;margin-top:5px;color:var(--muted)}
      .footer{margin-top:24px;color:#78869e;text-align:center;font-size:11px}
      @media(max-width:640px){body{padding:14px}.hero,.panel{padding:18px}.form-grid{grid-template-columns:1fr}.form-grid .full,.form-grid button,.form-grid .feedback{grid-column:1}.cards,.records{grid-template-columns:1fr}.topbar{align-items:flex-start;flex-direction:column}.actions button{flex:1}}
    `;
}

function renderStore(data, botName = "SatBot") {
    const alreadyPermanent = data.vipStatus.permanent === true;
    const activeStatus = data.vipStatus.permanent
        ? "👑 VIP Global Permanente"
        : data.vipStatus.active
            ? `👑 VIP Global ativo · ${escapeHtml(data.vipStatus.remainingText)}`
            : "VIP Global inativo";
    const modeMessage = alreadyPermanent
        ? "Sua Conta Central já possui VIP Global permanente; novos pedidos estão desativados."
        : data.paymentMode === "mercado_pago"
            ? "Pagamento Pix automático via Mercado Pago. O VIP é ativado após confirmação do pagamento."
        : "Pagamento manual por Pix. Faça o pedido e aguarde o SU enviar a chave; depois informe que pagou.";
    const plans = data.plans.length ? data.plans.map(plan => `<article class="plan-card">
      <h2>${escapeHtml(plan.name)}</h2><p>${durationLabel(plan)}</p><strong class="price">${formatPrice(plan.priceCents)}</strong>
      ${data.paymentMode === "mercado_pago" ? `<form class="buy-form" data-plan-id="${escapeHtml(plan.id)}"><label>E-mail para o pagamento<input name="email" type="email" maxlength="254" value="${escapeHtml(data.email)}" required><small>Usado pelo Mercado Pago para criar o Pix e vinculado à sua Conta Central.</small></label><button class="primary" type="submit"${alreadyPermanent ? " disabled" : ""}>Assinar com Pix</button></form>` :
        `<button class="primary buy-manual" type="button" data-plan-id="${escapeHtml(plan.id)}"${data.manualPaymentAvailable && !alreadyPermanent ? "" : " disabled"}>Solicitar assinatura</button>`}
    </article>`).join("") : `<p class="empty">Nenhum plano de VIP Global está disponível no momento.</p>`;
    const orders = data.orders.length ? data.orders.map(order => {
        const open = ["pending", "creating_payment", "payment_error", "awaiting_payment"].includes(order.status);
        const paymentDetails = order.status === "awaiting_payment" &&
            order.paymentProvider === "mercado_pago" && order.qrCode
            ? `<div class="qr"><img src="${qrDataUrl(order.qrCode)}" alt="QR Code Pix do pedido ${escapeHtml(order.id)}"></div><div class="actions">${order.ticketUrl ? `<a class="button primary" href="${escapeHtml(order.ticketUrl)}" target="_blank" rel="noopener noreferrer">Abrir link de pagamento</a>` : ""}</div>`
            : order.status === "pending"
                ? `<p>Aguardando o SU enviar a chave Pix deste pedido.</p>`
                : order.status === "awaiting_payment" &&
                order.paymentProvider === "manual" && order.manualPixKey
                ? `<p><strong>Chave Pix:</strong><br><code>${escapeHtml(order.manualPixKey)}</code></p>${order.manualInstructions ? `<p>${escapeHtml(order.manualInstructions)}</p>` : ""}${order.status === "awaiting_payment" && !order.paymentReportedAt ? `<button type="button" data-report="${escapeHtml(order.id)}">Já paguei</button>` : order.paymentReportedAt ? `<p>Pagamento informado em ${escapeHtml(formatDate(order.paymentReportedAt))}; aguardando confirmação da equipe.</p>` : ""}`
                : "";
        return `<article class="record-card"><header><strong>${escapeHtml(order.planName)} · ${formatPrice(order.priceCents)}</strong><span class="status${open ? " pending" : ""}">${statusLabel(order.status)}</span></header><p>Pedido ${escapeHtml(order.id)} · criado em ${escapeHtml(formatDate(order.createdAt))}${order.permanent ? "<br>Plano permanente" : ""}${order.paymentExpiresAt && open ? `<br>Prazo até ${escapeHtml(formatDate(order.paymentExpiresAt))}` : ""}</p>${order.paymentError ? `<p class="error">${escapeHtml(order.paymentError)}</p><button type="button" data-retry="${escapeHtml(order.id)}">Tentar gerar Pix novamente</button>` : ""}${order.paymentWarning ? `<p class="error">${escapeHtml(order.paymentWarning)}</p>` : ""}${paymentDetails}</article>`;
    }).join("") : `<p class="empty">Você ainda não fez pedidos de VIP Global.</p>`;
    return injectBrowserDialogs(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>VIP Global · ${escapeHtml(botName)}</title><style>${pageStyles()}</style></head><body><main class="page">
      <nav class="topbar"><a href="/dashboard">← Conta Central</a><span>${escapeHtml(botName)} · Assinatura VIP Global</span></nav>
      <header class="hero"><span class="eyebrow">CONTA CENTRAL</span><h1>VIP Global</h1><p>Uma assinatura compartilhada entre as plataformas vinculadas à sua Conta Central.</p><div class="vip-status">${activeStatus}</div></header>
      <section class="panel"><h1>Planos disponíveis</h1><p>${escapeHtml(modeMessage)}</p><div class="cards">${plans}</div><p class="feedback" id="storeFeedback" role="status" aria-live="polite"></p></section>
      <section class="panel"><h1>Seus pedidos</h1><p>O VIP é ativado depois da confirmação automática do Mercado Pago ou da confirmação manual da equipe.</p><div class="records">${orders}</div></section>
      <p class="notice">SatCoins e o VIP são recursos internos do SatBot. O pagamento é processado pelo Mercado Pago ou confirmado manualmente conforme as instruções apresentadas no pedido.</p><footer class="footer">SatBot · VIP Global</footer>
    </main><script>
      async function send(action,payload){const response=await fetch("/api/account/vip-global",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,...payload})});const result=await response.json();if(!response.ok)throw new Error(result.error||"Não foi possível concluir o pedido.");return result}
      function feedback(text,error=false){const node=document.getElementById("storeFeedback");node.textContent=text;node.classList.toggle("error",error)}
      document.querySelectorAll(".buy-form").forEach(form=>form.addEventListener("submit",async event=>{event.preventDefault();const button=form.querySelector("button");button.disabled=true;feedback("Gerando seu Pix...");try{await send("order.create",{planId:form.dataset.planId,email:form.elements.email.value});location.reload()}catch(error){feedback(error.message,true);button.disabled=false}}));
      document.querySelectorAll(".buy-manual").forEach(button=>button.addEventListener("click",async()=>{if(!await showStyledConfirm("Criar um pedido de VIP Global com pagamento manual por Pix?"))return;button.disabled=true;feedback("Criando seu pedido...");try{await send("order.create",{planId:button.dataset.planId});location.reload()}catch(error){feedback(error.message,true);button.disabled=false}}));
      document.querySelectorAll("[data-report]").forEach(button=>button.addEventListener("click",async()=>{if(!await showStyledConfirm("Confirma que você já realizou o pagamento Pix?"))return;button.disabled=true;try{await send("order.report",{orderId:button.dataset.report});location.reload()}catch(error){feedback(error.message,true);button.disabled=false}}));
      document.querySelectorAll("[data-retry]").forEach(button=>button.addEventListener("click",async()=>{button.disabled=true;feedback("Gerando outro Pix para o mesmo pedido...");try{await send("order.retry",{orderId:button.dataset.retry});location.reload()}catch(error){feedback(error.message,true);button.disabled=false}}));
      if(document.querySelector(".status.pending"))setTimeout(()=>location.reload(),30000);
    </script></body></html>`);
}

function renderAdmin(data, platform, botName = "SatBot") {
    const planCards = data.plans.length ? data.plans.map(plan => `<article class="record-card">
      <header><strong>${escapeHtml(plan.name)} · ${escapeHtml(plan.id)}</strong><span class="status">${plan.active === false ? "Inativo" : "Ativo"}</span></header>
      <form class="plan-edit" data-id="${escapeHtml(plan.id)}"><label>Nome<input name="name" maxlength="80" value="${escapeHtml(plan.name)}" required></label><div class="form-grid"><label>Valor em R$<input name="price" type="number" min="0.01" max="1000000" step="0.01" value="${(Number(plan.priceCents) / 100).toFixed(2)}" required></label><label>Tipo<select name="kind"><option value="duration"${plan.permanent ? "" : " selected"}>Por duração</option><option value="permanent"${plan.permanent ? " selected" : ""}>Permanente</option></select></label><label class="duration-field"${plan.permanent ? " hidden" : ""}>Duração em dias<input name="durationDays" type="number" min="0.01" max="3650" step="0.01" value="${plan.permanent ? "" : (Number(plan.durationMs) / 86_400_000).toFixed(2)}"${plan.permanent ? " disabled" : " required"}></label></div><div class="actions"><button type="submit">Salvar plano</button>${plan.active !== false ? `<button type="button" class="danger" data-archive="${escapeHtml(plan.id)}">Desativar</button>` : ""}</div></form></article>`).join("") : `<p class="empty">Nenhum plano cadastrado.</p>`;
    const orders = data.orders.length ? data.orders.map(order => {
        const open = ["pending", "creating_payment", "payment_error", "awaiting_payment"].includes(order.status);
        const controls = open
            ? `<div class="actions">${order.status === "pending" && order.paymentProvider === "manual" ? `<button class="primary" type="button" data-send-pix="${escapeHtml(order.id)}">Enviar chave Pix</button>` : ""}${order.paymentProvider === "manual" && order.paymentReportedAt && order.status === "awaiting_payment" ? `<button class="primary" type="button" data-approve="${escapeHtml(order.id)}">Confirmar pagamento</button>` : ""}<button class="danger" type="button" data-reject="${escapeHtml(order.id)}">Recusar/cancelar pedido</button></div>`
            : "";
        const manualInfo = order.paymentProvider === "manual"
            ? `<p>${order.manualPixKey ? `Chave Pix usada: <code>${escapeHtml(order.manualPixKey)}</code>` : "Chave Pix ainda não enviada."}${order.paymentReportedAt ? `<br>Pagamento informado em ${escapeHtml(formatDate(order.paymentReportedAt))}` : ""}</p>`
            : `<p>Mercado Pago · ID ${escapeHtml(order.paymentId || "aguardando criação")} · expira ${escapeHtml(formatDate(order.paymentExpiresAt))}</p>`;
        return `<article class="record-card"><header><strong>${escapeHtml(order.id)} · ${escapeHtml(order.planName)} · ${formatPrice(order.priceCents)}</strong><span class="status${open ? " pending" : ""}">${statusLabel(order.status)}</span></header><p>Conta Central: <code>${escapeHtml(order.centralId)}</code><br>Plano: ${durationLabel(order)}<br>Criado: ${escapeHtml(formatDate(order.createdAt))}</p>${manualInfo}${order.paymentWarning ? `<p class="error">${escapeHtml(order.paymentWarning)}</p>` : ""}${controls}</article>`;
    }).join("") : `<p class="empty">Nenhum pedido criado.</p>`;
    const vipUsers = data.vipUsers.length ? data.vipUsers.map(user => `<article class="vip-user"><strong>${escapeHtml(user.name)}</strong><small>Conta Central: <code>${escapeHtml(user.centralId)}</code> · ${escapeHtml(user.status.display)}</small><small>${user.platformAccounts.map(account => `${escapeHtml(account.platform)}: ${escapeHtml(account.platformId)}`).join(" · ") || "Sem plataforma vinculada"}</small></article>`).join("") : `<p class="empty">Nenhum VIP global ativo no momento.</p>`;
    const paymentMode = data.mercadoPago?.automaticEnabled
        ? "Mercado Pago automático ativo; novos pedidos usam Pix automático."
        : "Mercado Pago automático desligado; novos pedidos ficam aguardando o SU enviar uma chave Pix.";
    return injectBrowserDialogs(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>VIP Global · ${escapeHtml(botName)}</title><style>${pageStyles()}</style></head><body><main class="page">
      <nav class="topbar"><a href="/painel-su?plataforma=${encodeURIComponent(platform)}">← Painel de superusuário</a><span>${escapeHtml(botName)} · VIP Global · ${escapeHtml(platform)}</span></nav>
      <header class="hero"><span class="eyebrow">ADMINISTRAÇÃO GLOBAL</span><h1>VIP Global</h1><p>Gerencie planos, pagamentos, pedidos e concessões da Conta Central em todas as plataformas.</p></header>
      <section class="panel"><h1>Modo de pagamento</h1><p>${escapeHtml(paymentMode)}</p><a class="button" href="/painel-su/mercado-pago?plataforma=${encodeURIComponent(platform)}">Configurar Mercado Pago</a></section>
      <section class="panel"><h1>Instruções do pagamento manual</h1><p>O SU envia uma chave Pix individual em cada pedido. Estas instruções aparecem ao comprador depois do envio.</p><form id="manualPaymentForm" class="form-grid"><label class="full">Instruções adicionais<textarea name="instructions" maxlength="1000" rows="3" placeholder="Ex.: envie o comprovante pelo suporte após pagar.">${escapeHtml(data.payment.instructions)}</textarea></label><button class="primary" type="submit">Salvar instruções</button><p class="feedback" id="settingsFeedback" role="status"></p></form></section>
      <section class="panel"><h1>Planos</h1><p>Planos temporários são adicionados ao tempo restante do comprador. Planos permanentes tornam o VIP vitalício.</p><form id="planCreateForm" class="form-grid"><label>Nome<input name="name" maxlength="80" required></label><label>Valor em R$<input name="price" type="number" min="0.01" max="1000000" step="0.01" required></label><label>Tipo<select name="kind"><option value="duration">Por duração</option><option value="permanent">Permanente</option></select></label><label class="duration-field">Duração em dias<input name="durationDays" type="number" min="0.01" max="3650" step="0.01" required></label><button class="primary" type="submit">Criar plano</button><p class="feedback" id="planFeedback" role="status"></p></form><div class="records">${planCards}</div></section>
      <section class="panel"><h1>Concessão e edição manual</h1><p>Informe o ID Central ou o ID de uma plataforma vinculada. O comando <code>!set_vipg</code> também continua disponível para operações manuais.</p><form id="vipEditForm" class="form-grid"><label>ID Central ou ID do usuário<input name="targetId" maxlength="200" required></label><label>Plataforma do ID<select name="platform"><option value="whatsapp"${platform === "whatsapp" ? " selected" : ""}>WhatsApp</option><option value="telegram"${platform === "telegram" ? " selected" : ""}>Telegram</option><option value="discord"${platform === "discord" ? " selected" : ""}>Discord</option></select><small>Ignorada se o valor informado já for um ID Central.</small></label><label>Ação<select name="mode"><option value="duration">Definir duração</option><option value="permanent">Conceder permanente</option><option value="reset">Remover VIP</option></select></label><label>Operação da duração<select name="operation"><option value="set">Substituir tempo restante</option><option value="add">Adicionar ao tempo restante</option></select></label><label class="duration-field">Duração em dias<input name="durationDays" type="number" min="0.01" max="3650" step="0.01" value="30"></label><button class="primary" type="submit">Aplicar alteração manual</button><p class="feedback" id="vipEditFeedback" role="status"></p></form></section>
      <section class="panel"><h1>Pedidos</h1><p>Pedidos do Mercado Pago são ativados após confirmação automática. No modo manual, envie a chave Pix, aguarde o comprador informar que pagou e confirme ou recuse o pagamento.</p><div class="records">${orders}</div><p class="feedback" id="ordersFeedback" role="status"></p></section>
      <section class="panel"><h1>Usuários com VIP Global ativo</h1><div class="vip-user-list">${vipUsers}</div></section>
      <footer class="footer">SatBot · Painel de superusuário</footer>
    </main><script>
      const platform=${JSON.stringify(platform)};
      async function post(action,payload={}){const response=await fetch("/api/account/su/global-vip",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({platform,action,...payload})});const result=await response.json();if(!response.ok)throw new Error(result.error||"Não foi possível salvar.");return result}
      function feedback(id,text,error=false){const node=document.getElementById(id);node.textContent=text;node.classList.toggle("error",error)}
      function planValues(form){const fd=new FormData(form);const permanent=fd.get("kind")==="permanent";const price=Number(fd.get("price"));const durationDays=Number(fd.get("durationDays"));if(!Number.isFinite(price)||price<=0)throw new Error("Informe um preço maior que zero.");if(!permanent&&(!Number.isFinite(durationDays)||durationDays<=0))throw new Error("Informe uma duração maior que zero.");return{name:fd.get("name"),priceCents:Math.round(price*100),permanent,durationMs:permanent?0:Math.round(durationDays*86400000)}}
      function setupDuration(form){const kind=form.elements.kind;const field=form.querySelector(".duration-field");const input=field?.querySelector("input");if(!kind||!field||!input)return;const update=()=>{const permanent=kind.value==="permanent";field.hidden=permanent;input.disabled=permanent;input.required=!permanent};kind.addEventListener("change",update);update()}
      document.querySelectorAll("#planCreateForm,.plan-edit").forEach(setupDuration);
      document.querySelectorAll(".plan-edit").forEach(form=>form.addEventListener("submit",async event=>{event.preventDefault();try{await post("plan.edit",{id:form.dataset.id,...planValues(form)});location.reload()}catch(error){await showStyledAlert(error.message)}}));
      document.getElementById("planCreateForm")?.addEventListener("submit",async event=>{event.preventDefault();const form=event.currentTarget;const button=form.querySelector("button");button.disabled=true;try{await post("plan.create",planValues(form));location.reload()}catch(error){feedback("planFeedback",error.message,true);button.disabled=false}});
      document.getElementById("manualPaymentForm")?.addEventListener("submit",async event=>{event.preventDefault();const form=event.currentTarget;const fd=new FormData(form);try{const result=await post("payment.manual.update",{instructions:fd.get("instructions")});feedback("settingsFeedback",result.message||"Configuração salva.");setTimeout(()=>location.reload(),700)}catch(error){feedback("settingsFeedback",error.message,true)}});
      document.getElementById("vipEditForm")?.addEventListener("submit",async event=>{event.preventDefault();const form=event.currentTarget;const fd=new FormData(form);const payload={targetId:fd.get("targetId"),targetPlatform:fd.get("platform"),mode:fd.get("mode"),operation:fd.get("operation")};if(payload.mode==="duration"){const days=Number(fd.get("durationDays"));if(!Number.isFinite(days)||days<=0){feedback("vipEditFeedback","Informe uma duração maior que zero.",true);return}payload.durationMs=Math.round(days*86400000)}try{const result=await post("user.update",payload);feedback("vipEditFeedback",result.message||"VIP atualizado.");setTimeout(()=>location.reload(),900)}catch(error){feedback("vipEditFeedback",error.message,true)}});
      document.querySelectorAll("[data-archive]").forEach(button=>button.addEventListener("click",async()=>{if(!await showStyledConfirm("Desativar este plano? Pedidos já criados não serão alterados."))return;try{await post("plan.archive",{id:button.dataset.archive});location.reload()}catch(error){await showStyledAlert(error.message)}}));
      document.querySelectorAll("[data-send-pix]").forEach(button=>button.addEventListener("click",async()=>{const pixKey=await showStyledPrompt("Informe a chave Pix para este pedido.");if(!pixKey)return;button.disabled=true;try{await post("order.send-pix",{id:button.dataset.sendPix,pixKey});location.reload()}catch(error){feedback("ordersFeedback",error.message,true);button.disabled=false}}));
      document.querySelectorAll("[data-approve]").forEach(button=>button.addEventListener("click",async()=>{if(!await showStyledConfirm("Confirmar o recebimento do Pix e ativar o VIP Global?"))return;button.disabled=true;try{await post("order.approve",{id:button.dataset.approve});location.reload()}catch(error){feedback("ordersFeedback",error.message,true);button.disabled=false}}));
      document.querySelectorAll("[data-reject]").forEach(button=>button.addEventListener("click",async()=>{if(!await showStyledConfirm("Recusar/cancelar este pedido?"))return;button.disabled=true;try{await post("order.reject",{id:button.dataset.reject});location.reload()}catch(error){feedback("ordersFeedback",error.message,true);button.disabled=false}}));
    </script></body></html>`);
}

module.exports = { renderStore, renderAdmin };
