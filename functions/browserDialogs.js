"use strict";

function getBrowserDialogsMarkup() {
    return `<style>
      .styled-dialog-backdrop{position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;padding:20px;background:#050812cc;backdrop-filter:blur(7px)}
      .styled-dialog-backdrop[hidden]{display:none}
      .styled-dialog-panel{width:min(440px,100%);max-height:min(90vh,680px);overflow:auto;padding:24px;border:1px solid #a99dff66;border-radius:20px;background:radial-gradient(ellipse at top,#302a50 0,#1b2031 48%,#141925 100%);color:#f5f7fb;box-shadow:0 28px 100px #000b;font:14px/1.55 Inter,Segoe UI,Arial,sans-serif}
      .styled-dialog-panel h2{margin:0 0 9px;font-size:20px}
      .styled-dialog-panel p{margin:0;color:#c1c9df;white-space:pre-wrap;overflow-wrap:anywhere}
      .styled-dialog-input{display:block;width:100%;min-height:44px;margin-top:18px;padding:10px 12px;border:1px solid #626c8c;border-radius:10px;background:#0e1422;color:#fff;font:inherit}
      .styled-dialog-actions{display:flex;justify-content:flex-end;gap:9px;margin-top:22px}
      .styled-dialog-actions button{min-height:40px;padding:8px 14px;border:1px solid #9e91ff66;border-radius:10px;background:#8877ff24;color:#f5f7fb;font:inherit;font-weight:750;cursor:pointer}
      .styled-dialog-actions button:hover{background:#8877ff40}
      .styled-dialog-actions button[data-styled-cancel]{border-color:#ffffff25;background:#ffffff08;color:#d4d9e8}
      .styled-dialog-actions button:focus-visible,.styled-dialog-input:focus-visible{outline:2px solid #b9b0ff;outline-offset:2px}
      @media(max-width:480px){.styled-dialog-panel{padding:20px}.styled-dialog-actions button{flex:1}}
      @media(prefers-reduced-motion:no-preference){.styled-dialog-panel{animation:styled-dialog-enter .18s ease-out both}@keyframes styled-dialog-enter{from{opacity:0;transform:translateY(8px) scale(.98)}to{opacity:1;transform:translateY(0) scale(1)}}}
    </style>
    <script>
      (function(){
        const backdrop=document.createElement("div");
        backdrop.className="styled-dialog-backdrop";
        backdrop.hidden=true;
        backdrop.innerHTML='<section class="styled-dialog-panel" role="dialog" aria-modal="true" aria-labelledby="styledDialogTitle" aria-describedby="styledDialogMessage"><h2 id="styledDialogTitle"></h2><p id="styledDialogMessage"></p><input class="styled-dialog-input" id="styledDialogInput"><footer class="styled-dialog-actions"><button type="button" data-styled-cancel></button><button type="button" data-styled-accept></button></footer></section>';
        document.body.appendChild(backdrop);
        const title=backdrop.querySelector("#styledDialogTitle");
        const message=backdrop.querySelector("#styledDialogMessage");
        const input=backdrop.querySelector("#styledDialogInput");
        const cancelButton=backdrop.querySelector("[data-styled-cancel]");
        const acceptButton=backdrop.querySelector("[data-styled-accept]");
        let current=null;
        let previousFocus=null;
        function close(value){
          if(!current)return;
          const resolve=current.resolve;
          current=null;
          backdrop.hidden=true;
          input.hidden=true;
          if(previousFocus&&typeof previousFocus.focus==="function")previousFocus.focus();
          previousFocus=null;
          resolve(value);
        }
        function open(kind,text,defaultValue){
          if(current)close(kind==="confirm"?false:null);
          previousFocus=document.activeElement;
          title.textContent=kind==="confirm"?"Confirmar ação":kind==="prompt"?"Informação necessária":"Aviso";
          message.textContent=String(text==null?"":text);
          input.hidden=kind!=="prompt";
          input.value=kind==="prompt"?String(defaultValue==null?"":defaultValue):"";
          cancelButton.hidden=kind==="alert";
          cancelButton.textContent=kind==="prompt"?"Cancelar":"Não";
          acceptButton.textContent=kind==="confirm"?"Confirmar":kind==="prompt"?"Continuar":"Fechar";
          backdrop.hidden=false;
          return new Promise(resolve=>{
            current={kind,resolve};
            (kind==="prompt"?input:acceptButton).focus();
          });
        }
        acceptButton.addEventListener("click",()=>close(current&&current.kind==="confirm"?true:current&&current.kind==="prompt"?input.value:undefined));
        cancelButton.addEventListener("click",()=>close(current&&current.kind==="confirm"?false:null));
        backdrop.addEventListener("click",event=>{if(event.target===backdrop)close(current&&current.kind==="confirm"?false:null)});
        input.addEventListener("keydown",event=>{if(event.key==="Enter"){event.preventDefault();close(input.value)}});
        document.addEventListener("keydown",event=>{
          if(!current)return;
          if(event.key==="Escape"){event.preventDefault();close(current.kind==="confirm"?false:null)}
          if(event.key==="Tab"){
            const controls=current.kind==="prompt"?[input,cancelButton,acceptButton]:current.kind==="confirm"?[cancelButton,acceptButton]:[acceptButton];
            const activeIndex=controls.indexOf(document.activeElement);
            event.preventDefault();
            const nextIndex=event.shiftKey
              ?activeIndex<=0?controls.length-1:activeIndex-1
              :activeIndex===controls.length-1?0:activeIndex+1;
            controls[nextIndex].focus();
          }
        });
        window.showStyledConfirm=text=>open("confirm",text);
        window.showStyledPrompt=(text,defaultValue)=>open("prompt",text,defaultValue);
        window.showStyledAlert=text=>open("alert",text);
      })();
    </script>`;
}

function injectBrowserDialogs(html) {
    if (typeof html !== "string") throw new TypeError("O HTML da página precisa ser um texto.");
    const closingBody = /<\/body\s*>/i;
    if (!closingBody.test(html)) throw new Error("Não foi possível instalar os diálogos estilizados nesta página.");
    return html.replace(closingBody, `${getBrowserDialogsMarkup()}</body>`);
}

module.exports = { getBrowserDialogsMarkup, injectBrowserDialogs };
