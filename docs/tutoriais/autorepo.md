[Voltar para Comandos de administração](./comandos-adm.md) · [Voltar para Tutoriais](../tutoriais.md)

# Autorepo — respostas automáticas por palavras-chave

O comando `!autorepo` gerencia respostas e reações automáticas acionadas por
palavras-chave no grupo. Você pode criar gatilhos locais (exclusivos do grupo)
e controlar se o catálogo global oficial do bot também será utilizado.
O catálogo global já vem com 168 respostas e reações temáticas de Re:Zero.

## Permissões

- Administradores do chat
- Superusuários (owners)

## Aliases

`!autoresposta`, `!auto_resposta`, `!autoresp`, `!respostas`

## Subcomandos

| Comando | Descrição |
|---|---|
| `!autorepo on` | Ativa as respostas automáticas (locais + globais) |
| `!autorepo off` | Desativa o autorepo no grupo |
| `!autorepo global on` | Reativa as respostas globais oficiais no grupo |
| `!autorepo global off` | Desativa apenas as respostas globais, mantendo as locais |
| `!autorepo learning on` | Autoriza o aprendizado global somente neste grupo |
| `!autorepo learning off` | Bloqueia o aprendizado neste grupo |
| `!autorepo learning status` | Exibe a autorização local e o estado global |
| `!autorepo add <gatilho> = <resposta>` | Adiciona uma resposta de texto local |
| `!autorepo add react <gatilho> = <emoji>` | Adiciona uma reação com emoji |
| `!autorepo add contains <gatilho> = <resposta>` | Gatilho por palavra contida na mensagem |
| `!autorepo add starts <gatilho> = <resposta>` | Gatilho por início da mensagem |
| `!autorepo add ends <gatilho> = <resposta>` | Gatilho pelo final da mensagem |
| `!autorepo del <gatilho>` | Remove uma resposta local |
| `!autorepo list` | Lista todas as respostas do grupo |
| `!autorepo status` | Exibe o estado atual do autorepo |
| `!autorepo limpar` | Remove todas as respostas locais |
| `!autorepo help` | Mostra a ajuda completa |

## Como usar

### 1. Ativar ou desativar

```
!autorepo on
!autorepo off
```

Ao ativar com `!autorepo on`, tanto as respostas locais quanto as globais ficam
ativas simultaneamente.

### 2. Controlar respostas globais

```
!autorepo global off
!autorepo global on
```

Use `global off` para ignorar o catálogo oficial e usar apenas as respostas
cadastradas localmente pelo grupo.

### 3. Adicionar respostas

**Resposta de texto exata (padrão):**
```
!autorepo add regras = 📜 Respeitem as regras do grupo!
!autorepo add pix = 💸 Chave Pix: pix@exemplo.com
!autorepo add oi = Olá, {user}! Bem-vindo(a) ao {grupo}!
```

**Reação com emoji:**
```
!autorepo add react bom dia = ☀️
!autorepo add react satbot = 🤖
!autorepo add react parabens = 🎉
```

**Gatilho por palavra contida na mensagem (`contains`):**
```
!autorepo add contains suporte = 📞 Chame um administrador no privado!
!autorepo add contains meme = 😂
```

**Gatilho por início da mensagem (`starts`):**
```
!autorepo add starts salve = Salve, {user}! Tmj 👊
```

**Gatilho pelo final da mensagem (`ends`):**
```
!autorepo add ends desu = ...Meu cérebro estremece, desu! 🤪
```

Quando mais de uma resposta combina, o sistema prioriza mensagem exata, depois
início/final e, por último, frase contida. Respostas com a mesma prioridade e
gatilho podem variar aleatoriamente.

### 4. Remover uma resposta

```
!autorepo del regras
!autorepo del bom dia
```

### 5. Listar e consultar

```
!autorepo list
!autorepo status
```

### 6. Limpar todas as respostas locais

```
!autorepo limpar
```

## Variáveis aceitas no texto da resposta

| Variável | Descrição |
|---|---|
| `{user}` ou `{nome}` | Nome do usuário que enviou a mensagem |
| `{bot}` | Nome configurado do bot |
| `{grupo}` ou `{chat}` | Nome do grupo atual |
| `{hora}` ou `{horario}` | Hora atual (ex: 08:55) |
| `{horas}` | Hora completa com segundos (ex: 08:55:40) |
| `{data}` | Data atual (ex: 09/10/2026) |
| `{dia_semana}` | Dia da semana (ex: sexta-feira) |
| `{saudacao}` | Saudação automática (Bom dia / Boa tarde / Boa noite) |

## Observações

- Funciona **apenas em grupos** — não disponível no privado.
- **Não funciona em comunidades.**
- Cada resposta local tem um cooldown de 5 segundos entre ativações.
- As 168 respostas pré-configuradas de Re:Zero são adicionadas uma única vez ao
  catálogo global existente; elas não substituem as configurações já salvas.
- Superusuários podem consultar o catálogo global paginado com
  `!autorepo_G list [pagina]`.
- Somente superusuários podem controlar o aprendizado global:
  `!autorepo_G learning on|off|status`. Ele começa desligado e aprende quando
  alguém responde com texto a uma mensagem citada em qualquer grupo. Também
  reconhece mensagens citadas que contenham apenas mídia, usando o tipo da mídia
  como gatilho.
- Ativar o aprendizado global não libera chats: um administrador de cada grupo
  precisa autorizar separadamente com `!autorepo learning on`. Essa autorização
  é independente de `!autorepo on`.
- Consulte e remova o que foi aprendido com
  `!autorepo_G learning list [pagina]` e
  `!autorepo_G learning del <gatilho>`. Respostas diferentes ao mesmo gatilho
  são mantidas e escolhidas com pesos baseados na frequência de uso.
- O aprendizado global é armazenado separadamente em
  `settings/autorepo-learning.json`; as respostas oficiais permanecem em
  `settings/autorepo-global.json`. Use `!autorepo_G learning reset` para limpar
  todos os dados aprendidos sem alterar as respostas oficiais nem o estado
  ligado/desligado do aprendizado.
- O material aprendido só é usado em grupos com `!autorepo on` e respostas
  globais ativas.
