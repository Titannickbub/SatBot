# Planejamento de Re:Zero para o RPG

**Status:** catálogo e primeira etapa do sistema implementados. Este documento registra o conteúdo aplicado e separa as especialidades já funcionais das ideias que ainda dependem de mecânicas futuras.

## Decisões já alinhadas

- Manter as raridades dos 24 personagens atuais. Subaru continua Comum e elegível como inicial; seu retorno após a morte continua usando o respawn existente.
- Cada personagem tem cinco golpes permanentes e limite de cinco golpes aprendidos.
- Preservar os 71 golpes atuais. A migração manteve seus IDs e completou os kits; os golpes genéricos do HTML não foram importados automaticamente. Nenhum golpe antigo foi substituído.
- Os personagens novos usarão apenas as raridades já suportadas: Comum, Incomum, Raro, Épico e Lendário. Não criar Mítico.
- Todas as Bruxas da lista manterão o Miasma da Bruxa, além de suas habilidades exclusivas. Pandora também recebe Miasma por ser uma Bruxa.
- “Novo” ou “adaptado” neste documento significa proposta de golpe para o RPG; não afirma que o nome seja uma técnica oficial do anime.

## Estado atual e plano de IDs

O catálogo em `settings/rpg/personagens.json` contém 57 personagens e 285 golpes. Os 24 personagens atuais mantêm IDs `0–23`; os 33 novos usam `24–56`. Os golpes atuais mantêm IDs `0–70`, e os 214 novos usam `71–284`.

Plano inicial, sem remover golpes existentes:

- IDs de personagem `0–23` e golpes `0–70` foram preservados.
- Foram adicionados 49 golpes para completar os kits atuais e 165 para os 33 novos, totalizando 285 golpes.
- Os novos IDs podem ser sequenciais a partir de `71`; lacunas futuras não exigem renumerar golpes.
- IDs de golpe são globais, mesmo quando organizados por personagem. Não reutilizar um ID que outro personagem ou um golpe clonado ainda referencie.
- Se um golpe antigo for substituído, manter o ID daquele golpe apenas após conferir referências e saves. Um jogador que já aprendeu esse ID passará a ter a nova definição; a migração deve limpar avisos pendentes/IDs esquecidos inconsistentes.
- `limiteGolpesAprendidos: 5` está definido para todos. Os golpes permanentes mantêm seus níveis de desbloqueio.

Os atributos iniciais dos personagens novos foram normalizados pela raridade, usando a soma de referência atual: Comum 393, Incomum 415, Raro 435, Épico 461 e Lendário 478. Golpes novos receberam valores iniciais de nível, dano e custo compatíveis com o catálogo existente; esses valores ainda devem ser ajustados com dados de partidas reais.

## Sistemas implementados no RPG Maker e no combate

### RPG Maker e catálogo

1. **Limite de golpes:** todos os personagens têm limite de cinco golpes aprendidos e cinco golpes permanentes.
2. **Especialidades configuráveis:** o RPG Maker aceita passivas em JSON por personagem. Tipos suportados: `furia`, `team_synergy`, `invocation_mastery`, `first_type_resistance`, `invocation_guard`, `critical`, `first_hit_resistance` e `first_effect_immunity`.
3. **Fúria:** a configuração aceita gatilhos por HP, uso de golpe específico ou invocação, duração e bônus independentes de dano, redução de dano e custos de recursos.
4. **Sinergias de equipe:** passivas podem verificar se um aliado específico está vivo na equipe, sem confundir a condição com golpes combinados (`personagemSecundarioId`).
5. **Ações de golpe:** o editor e o combate suportam ataque, cura, escudo e concentração, além de efeitos passivos e categoria de invocação. Efeitos mais complexos — como fascinação, compartilhamento de dano e alteração temporária de atributos — continuam futuros.
6. **Categoria de invocação:** `categoria: "invocacao"` é independente do tipo elemental/físico. A primeira versão não cria criaturas; o golpe causa dano imediato e pode aplicar dano passivo por rodada.
7. **Tipos de dano:** Terra e Luz foram adicionados. “Invocação” não é uma fraqueza elemental.
8. **Validação e migração:** o catálogo valida IDs, tipos, passivas e kits; IDs antigos e dados dos jogadores são preservados. A imagem é opcional para personagens novos.

### Combate

- Aplicar passivas, sinergias e durações no estado da batalha, sem gravar estados temporários no perfil permanente do jogador.
- O histórico de batalha registra a ativação e os efeitos das passivas e ações especiais.
- Efeitos iguais não acumulam; escudos, resistências, fraquezas e redução por categoria são resolvidos pelo motor de combate.
- Preservar o respawn de Subaru (`respawnLevel: 1`).
- O efeito global **Miasma da Bruxa** já existe como efeito de presença ID `7` e o combate já evita duplicar a mesma presença na equipe. Manter esse comportamento; aplicar o efeito também a Pandora.
- Minerva pode usar golpes de cura (`tipoAcao: "cura"`), já suportados; não precisa de uma passiva de cura separada nesta primeira versão.

### Invocações simuladas — primeira versão

- Um golpe de invocação continua sendo uma ação normal de ataque, identificada por `categoria: "invocacao"`. A mensagem diz que o personagem invocou a criatura; nenhuma entidade é criada.
- O golpe causa seu dano imediato normal e aplica um efeito de dano passivo por rodada ao alvo, representando a criatura atacando durante a batalha. O efeito também recebe a categoria `invocacao`, para que passivas consigam reconhecê-lo nos turnos seguintes.
- Não há HP, turno, alvo ou ação própria para a criatura. O dono do golpe continua sendo o personagem que a invocou.
- Reutilizar o sistema atual de efeitos persistentes: o dano passivo permanece até o fim da batalha e uma cópia do mesmo efeito não acumula nem se renova. Golpes repetidos ainda causam seu dano imediato.
- A categoria do golpe é independente do tipo de dano: uma mordida invocada pode ser Física e de Invocação ao mesmo tempo. Fraquezas/afinidades elementais continuam valendo normalmente.
- Resolver a mitigação por categoria tanto no dano imediato quanto em cada aplicação do dano passivo. Assim, a proteção de Meili não depende do nome do golpe nem deixa passar os ataques simulados nas rodadas seguintes.
- Otto recebe 20% de desconto em mana e stamina nos golpes de invocação. Daphne pode aplicar efeitos passivos de Mabeasts. Meili recebe zero dano dos golpes de invocação e, enquanto estiver viva, reduz em 50% esse dano para os aliados. Esses percentuais são valores iniciais para teste.
- No futuro, pode-se trocar a simulação por criaturas reais. Os IDs e nomes dos golpes permanecem; a resolução da categoria é que passa a controlar entidades, duração e turnos.

### Escopo implementado e etapas futuras

**Implementado:** cinco golpes por personagem, IDs e raridades preservados, atributos normalizados, invocações simuladas, passivas configuráveis, suporte a escudo/concentração, ausência de imagem e Miasma das Bruxas.

**Etapas futuras:** criaturas de invocação reais com HP/turnos próprios, cópia/roubo de golpes ou memórias, compartilhamento de dano, controle/fascinação, alteração temporária de atributos, envelhecimento e reescrita de eventos. Essas mecânicas exigem estado próprio de batalha e não devem ser simuladas por descrições de texto.

## Personagens atuais

As raridades abaixo são as atuais e devem permanecer sem alteração. “Manter” enumera os golpes existentes; “Adicionar” completa o kit. Nenhum golpe atual foi removido nesta primeira versão.

| ID | Personagem | Manter | Adicionar | Especialidade |
|---:|---|---|---|---|
| 0 | Emilia — Comum | Huma; El Huma; Al Huma; Cura Glacial | Prisão de Cristal | O primeiro golpe de Fogo recebido na batalha causa 50% menos dano. Um uso por batalha. |
| 1 | Subaru Natsuki — Comum | Estalo de chicote; Shamac; Investida Desesperada | Providência Invisível; Laço de Chicote | Manter o respawn atual como Retorno após a Morte; não tratá-lo como cura nem como golpe repetível. |
| 2 | Rem — Raro | Huma (Água); Maça Esmagadora; Despertar do Chifre; Cura Aquática | Redemoinho da Maça Oni | Fúria Oni: proposta de ativação ao chegar a 50% de HP; aumenta dano por duração curta. |
| 3 | Reinhard van Astrea — Lendário | Corte do Cavaleiro; Golpe da Bênção | Espada do Dragão Reid; Bênção da Espada; Corte do Santo da Espada | Bênção defensiva: ignorar o primeiro efeito negativo recebido na batalha. |
| 4 | Ram — Raro | Fura (Vento); El Fura; Al Fura | Lâmina de Fura; Vendaval Carmesim | Especialista em vento. Não recebe Fúria Oni: Ram perdeu o chifre. |
| 5 | Beatrice — Épico | Minya; Al Shamac | Murak; El Shamac; Al Minya | Se Subaru estiver vivo na equipe, golpes de Beatrice custam 50% menos mana. |
| 6 | Elsa Granhiert — Épico | Corte das Adagas; Investida da Caçadora | Dança das Adagas; Rasgo do Ponto Vital; Caçada da Víscera | Especialista em críticos. Valores iniciais para teste: 20% de chance e multiplicador 1,75×. |
| 7 | Roswaal L. Mathers — Épico | Labareda Carmesim; Inferno do Marquês | Fura: Lança de Vento; Dona: Prisão de Terra; Jiwald: Lança de Luz | Diversificar os elementos dos golpes. Escolher poucas afinidades elementais para não torná-lo resistente a tudo. |
| 8 | Puck — Épico | Estilhaços de Gelo; Rajada Boreal; Tempestade Gélida Conjunta | Barreira de Geada; Forma do Fim | Grande Espírito; a forma do fim deve ser golpe de alto custo e uso limitado. |
| 9 | Felix Argyle — Comum | Cura do Curandeiro; Recuperação Avançada; Jato d'Água; Cura em Dueto | Restauração de Feris | Manter foco em cura e suporte; aproveitar `tipoAcao: "cura"`. |
| 10 | Garfiel Tinsel — Raro | Golpe de Garra; Investida da Fera; Investida Coordenada | Forma de Tigre; Rugido do Guardião | Fúria ligada à transformação: aumenta dano e reduz custo de stamina por duração curta. |
| 11 | Otto Suwen — Comum | Bastonada Estratégica; Ataque Coordenado | Chamado dos Ulgarm; Comando das Bestas; Manada Protetora | Afinidade com invocações: 20% menos mana e stamina nos golpes com categoria `invocacao`. |
| 12 | Petelgeuse Romanée-Conti — Épico | Mãos Invisíveis; Cortina de Mãos; Enxame do Arcebispo; Laço de Fanatismo | Mãos Invisíveis: Esmagamento | Sem passiva exclusiva nesta etapa; os golpes e o Miasma não devem ser confundidos. |
| 13 | Regulus Corneas — Lendário | Golpe do Pequeno Rei; Autoridade Absoluta; Julgamento do Arcebispo | Barreira do Pequeno Rei; Coração Imutável | Implementar escudo que absorve dano, com limite e duração; não imunidade permanente. |
| 14 | Capella Emerada Lugunica — Épico | Garras Dracônicas; Corpo Mutável; Metamorfose Dracônica | Escamas da Imperatriz; Forma Alada | Metamorfose pode conceder resistência temporária a um tipo de dano; requer efeito de afinidade temporária. |
| 15 | Sirius Romanée-Conti — Épico | Correntes da Ira; Ressonância da Ira; Incêndio de Loucura | Elo de Ressonância; Coro da Ira | Ressonância: parte do dano a um alvo marcado ecoa nos demais inimigos; exige regra de compartilhamento. |
| 16 | Shaula — Épico | Disparo de Meteora; Mira de Longo Alcance; Rajada de Meteora | Cauda de Escorpião; Chuva de Meteora | Combate à distância e ataque de cauda; não precisa de passiva nova no MVP. |
| 17 | Echidna — Lendário | Shamac da Ganância; Chama da Bruxa da Ganância; Veredito da Ganância | Chá da Bruxa; Contrato da Ganância | Conhecimento da Bruxa: primeira vez que identifica um tipo de golpe inimigo, recebe pequeno desconto de mana contra aquele tipo. |
| 18 | Minerva — Épico | Golpe Restaurador; Punho da Ira; Cura da Bruxa da Ira | Punho Restaurador; Milagre da Ira | Os golpes novos são curas. Não criar uma segunda camada de cura passiva. Mantém Miasma. |
| 19 | Daphne — Raro | Correntes da Fome; Mordida Voraz; Banquete das Bestas | Matilha de Ulgarm; Coelhos Brancos | Golpes de invocação simulada com dano passivo de Mabeasts. Mantém Miasma. |
| 20 | Typhon — Raro | Julgamento da Inocência; Quebra da Culpa; Sentença do Orgulho | Toque do Pecador; Julgamento Final | Marcar o alvo após um golpe; próximo golpe de Typhon contra ele recebe bônus moderado. Mantém Miasma. |
| 21 | Carmilla — Épico | Encanto da Bruxa da Luxúria; Ilusão da Pessoa Amada; Sussurro Irresistível | Véu da Pessoa Amada; Fascinação da Bruxa | Fascinação reduz o dano do alvo por uma rodada; evitar fazê-lo perder o turno. Mantém Miasma. |
| 22 | Sekhmet — Lendário | Vento Preguiçoso; Pressão da Bruxa da Preguiça; Onda de Força da Preguiça | Concentração Preguiçosa; Mão da Bruxa | Concentrar-se consome uma ação; o próximo golpe recebe bônus de dano e encerra a concentração. Mantém Miasma. |
| 23 | Satella — Lendário | Mãos da Inveja; Manto da Bruxa da Inveja; Sombra Devoradora | Cárcere da Inveja; Sepulcro das Sombras | Manter Miasma e especialidade de sombras; sem segundo efeito de presença acumulável. |

## Personagens novos

IDs `24–56`, na ordem abaixo. As raridades usam a escala existente; “Mítico” do HTML foi convertido para Lendário, sem alterar a escala do jogo. Os nomes de golpes são adaptações para o RPG, não garantias de nomenclatura oficial.

| ID | Personagem — raridade | Cinco golpes | Especialidade/observação |
|---:|---|---|---|
| 24 | Frederica Baumann — Raro | Presas de Cristal; Investida da Meio-Fera; Garra Guardiã; Rugido da Irmã Mais Velha; Proteção de Garfiel | Com Garfiel vivo na equipe, +50% de agilidade. |
| 25 | Felt — Comum | Furto Relâmpago; Finta do Beco; Corrida pela Capital; Estilingue Improvisado; Fuga Improvável | Perfil rápido e evasivo; habilidade de esquiva fica para quando houver defesa/esquiva no combate. |
| 26 | Julius Juukulius — Épico | Lâmina dos Seis Espíritos; Clarão de Ia; Rajada de Kuu; Corte de Reki; Formação de Cavaleiro | Modelar os seis espíritos com até duas afinidades e uma fraqueza; selecionar os tipos após balanceamento. Conferir nomes antes de declarar qualquer um como canônico. |
| 27 | Crusch Karsten — Raro | Vento da Verdade; Lâmina de Fura; Estocada da Duquesa; Corrente de Ar; Juramento de Karsten | “Vento da Verdade”: ao revelar um tipo usado pelo inimigo, Crusch ganha resistência temporária a esse tipo. |
| 28 | Wilhelm van Astrea — Lendário | Corte do Espadachim Demoníaco; Lâmina da Vingança; Ritmo do Espadachim Demoníaco; Estocada do Velho Mestre; Dança de Duas Lâminas | Especialista em críticos/contra-ataque. Os nomes são adaptações, não técnicas oficiais confirmadas. |
| 29 | Anastasia Hoshin — Comum | Comando da Presa de Ferro; Aposta Calculada; Formação Mercenária; Barganha Oportuna; Raposa de Kararagi | A habilidade de itens/descontos fica pendente até existir sistema de itens. Pode dar bônus à equipe da Presa de Ferro. |
| 30 | Aldebaran — Raro | Corte do Elmo Negro; Investida de Al; Guarda de Um Braço; Contra-ataque do Cavaleiro; Sobrevivente de Outro Mundo | Não inventar regra para sua autoridade sem validar o material de origem; kit inicial focado em combate físico. |
| 31 | Priscilla Barielle — Lendário | Corte da Flor Sangrenta; Sol de Yang; Dança da Imperatriz; Chama da Realeza; Fortuna de Priscilla | Sorte: uma vez por batalha, reduzir o primeiro dano recebido. Percentual a balancear; não usar “sobrevive com 1 HP”, que duplicaria o papel do respawn. |
| 32 | Meili Portroute — Incomum | Ulgarm: Mordida; Matilha da Caçada; Comando de Mabeast; Investida do Lobo Negro; Laço da Domadora | Imune ao dano imediato/passivo de invocações; enquanto viva, reduz em 50% esse dano para a equipe. |
| 33 | Patrasche — Raro | Investida da Dragão-Terra; Garras de Patrasche; Mordida da Dragão-Terra; Proteção de Subaru; Travessia do Deserto | Se Subaru estiver na equipe, pode protegê-lo compartilhando uma parte limitada do dano. |
| 34 | Pandora — Lendário | Reescrita da Vaidade; Retorno da Aparição; Ilusão da Bruxa; Página Reescrita; Decreto da Vaidade | Mantém Miasma. Proposta de reverter um efeito negativo uma vez por batalha; revisar contra abusos e spoilers. |
| 35 | Hector — Lendário | Pressão da Melancolia; Gravidade Opressora; Queda Forçada; Passo Desolador; Esmagamento Gravitacional | Efeito de gravidade reduz temporariamente agilidade ou aumenta custo de stamina do alvo. |
| 36 | Lye Batenkaitos — Épico | Mordida da Memória; Devorar Recordação; Fome do Arcebispo; Banquete do Nome; Voracidade de Lye | Ideia para fase futura: copiar temporariamente um golpe que o adversário já usou, apenas na batalha atual. |
| 37 | Roy Alphard — Épico | Devorador de Nomes; Gula do Arcebispo; Caçada da Memória; Banquete de Roy; Apetite Insaciável | Diferenciar de Lye: aplicar marca de “nome devorado” que enfraquece uma passiva por uma rodada; depende do sistema de passivas. |
| 38 | Louis Arneb — Épico | Fragmento de Memória; Ecos da Gula; Recordação Roubada; Reflexo do Inimigo; Fome de Louis | Proposta futura: reproduzir uma versão enfraquecida de um golpe já visto; não persistir no save. |
| 39 | Cecilus Segmunt — Lendário | Corte do Relâmpago Azul; Desembainhar Celeste; Dança das Duas Espadas; Vendaval Azul; Ruptura do Espadachim | Alta agilidade e bônus de crítico moderado; sem multiplicar os dois bônus em excesso. |
| 40 | Halibel — Lendário | Passo das Sombras; Garras do Lobo; Corte do Shinobi; Investida da Lua; Caçada Silenciosa | Perfil veloz; habilidade de evasão fica condicionada à futura mecânica de defesa. Validar técnicas específicas no material de origem. |
| 41 | Vincent Vollachia — Lendário | Ordem Imperial: Avançar; Ordem Imperial: Recuar; Lâmina do Imperador; Formação de Vollachia; Estratégia de Vincent | Comandante: bônus pequeno de dano para aliados enquanto Vincent estiver vivo. |
| 42 | Yorna Mishigure — Épico | Casamento de Almas; Chama da Alma; Dança de Yang; Vínculo de Yorna; Brasa de Mishigure | “Casamento de Almas” liga um aliado e compartilha uma parcela limitada de cura; depende de estado de vínculo. |
| 43 | Olbart Dunkelkenn — Épico | Envelhecimento Súbito; Ninjutsu do Ancião; Passo do Teletransporte; Corpo Miniaturizado; Golpe da Reversão | “Envelhecimento” reduz temporariamente agilidade ou dano do alvo; confirmar se a representação corresponde à versão desejada. |
| 44 | Jamal Aurelius — Incomum | Lâmina de Jamal; Investida de Vollachia; Corte do Mercenário; Guarda de Aurelius; Avanço Desesperado | Sem passiva exclusiva no MVP; confirmar origem e caracterização antes de atribuir poderes específicos. |
| 45 | Todd Fang — Raro | Emboscada do Soldado; Faca Oculta; Armadilha de Campo; Golpe Oportunista; Sobrevivência de Todd | Bônus no primeiro golpe contra um inimigo que ainda não agiu; proposta tática, não nome canônico. |
| 46 | Mimi Pearlbaton — Incomum | Garras da Trigêmea; Investida de Mimi; Ataque da Presa de Ferro; Trinca Coordenada; Laço de Mimi | Com Hetaro/Tivey: compartilhar parte limitada do dano, respeitando o efeito da bênção dos trigêmeos. |
| 47 | Hetaro Pearlbaton — Comum | Guarda de Hetaro; Formação da Presa de Ferro; Corte do Comandante; Cobertura de Mimi; Ordem de Avanço | Sinergia com Mimi e Tivey; bônus defensivo quando os três estiverem na equipe. |
| 48 | Tivey Pearlbaton — Comum | Disparo Calculado; Tática do Monóculo; Comando da Presa de Ferro; Cobertura dos Irmãos; Plano de Retirada | Sinergia com os trigêmeos; pequeno desconto de stamina nos golpes combinados. |
| 49 | Ricardo Welkin — Raro | Machado da Presa de Ferro; Investida do Lobo; Rugido do Capitão; Ombro de Ricardo; Proteção do Bando | Perfil de linha de frente; bônus pequeno de proteção para aliados da Presa de Ferro. |
| 50 | Marcos Gildark — Lendário | Corte do Capitão; Lâmina da Guarda Real; Estocada Precisa; Comando do Pelotão; Avanço de Gildark | Liderança: bônus pequeno para aliados; confirmar papel e habilidades no material de origem. |
| 51 | Clind — Épico | Selo de Clind; Barreira do Mentor; Passo do Contrato; Vórtice Arcano; Círculo de Contenção | Kit provisório; validar poderes e spoilers antes de fechar uma passiva. |
| 52 | Petra Leyte — Comum | Vassoura Veloz; Recado Urgente; Coragem de Arlam; Serviço Impecável; Ordem de Petra | Perfil de suporte; um golpe pode conceder um bônus curto a um aliado, após existir sistema de buffs. |
| 53 | Claudius — Incomum | Lâmina de Claudius; Guarda do Cavaleiro; Estocada de Aço; Postura de Combate; Juramento da Guarda | Kit provisório de combatente; validar identidade e origem antes de atribuir habilidade exclusiva. |
| 54 | Zarestia — Lendário | Luz de Zarestia; Véu Estelar; Lança Astral; Constelação Protetora; Queda Celestial | Kit provisório de espírito; validar poderes e origem. Não recebe Miasma sem confirmação de que integra o grupo das Bruxas. |
| 55 | Reid Astrea — Lendário | Fenda do Céu; Corte do Primeiro Santo; Lâmina sem Guarda; Espada de Reid; Desafio do Primeiro Espadachim | Espadachim de alto crítico e dano físico; diferenciar suas técnicas das de Reinhard e Wilhelm. |
| 56 | Flugel — Lendário | Lança das Plêiades; Mapa do Sábio; Jardim da Torre; Constelação de Flugel; Plano do Sábio | Kit deliberadamente provisório: a série não apresenta um conjunto de golpes confirmado para usar como referência. |

## Regras particulares e pontos de equilíbrio

- **Miasma:** manter o efeito atual para Echidna, Minerva, Daphne, Typhon, Carmilla, Sekhmet e Satella; adicionar Pandora. O mesmo Miasma não deve causar dano várias vezes por rodada só porque há várias Bruxas na equipe.
- **Passivas já configuradas:** Emilia reduz em 50% o primeiro golpe de Fogo; Rem ativa Fúria abaixo de 50% de HP; Garfiel ativa Fúria com Forma de Tigre; Beatrice reduz em 50% o custo de mana com Subaru; Frederica ganha 50% de agilidade com Garfiel; Otto reduz em 20% os custos de invocação; Meili é imune a invocações e protege aliados vivos contra elas; Reinhard bloqueia o primeiro efeito; Priscilla reduz o primeiro dano; Elsa, Wilhelm e Cecilus têm passivas de crítico.
- **Fúria:** Rem ativa ao atingir o limite de HP; Garfiel ativa por golpe específico. Os bônus e custos são independentes e configuráveis por personagem.
- **Crítico:** Elsa, Wilhelm e Cecilus usam a passiva configurável de crítico. A batalha informa quando o crítico ativa.
- **Cura:** Felix continua o especialista em cura. Minerva recebe golpes de cura próprios; não criar cura automática além deles na primeira versão.
- **Invocação simulada:** Otto, Meili e Daphne usam golpes categorizados como `invocacao`, com dano imediato e efeito passivo; não criam entidades. Patrasche é uma personagem de equipe, não uma invocação. A resistência de Meili não deve anular golpes comuns que não sejam invocações.
- **Invocação real:** entidades com HP, turnos e alvos próprios ficam para uma etapa futura e substituem a simulação sem renumerar os golpes.
- **Golpes copiados:** qualquer cópia de Lye/Louis/Roy deve existir só no estado da batalha. Nunca adicionar o golpe ao perfil permanente do jogador.
- **Defesa e esquiva:** Felt e Halibel podem ter perfil de agilidade desde já; passivas de esquiva aguardam uma mecânica de defesa para não inventar um segundo sistema de resolução de acerto.
- **Habilidades sem base confirmada:** para Aldebaran, Jamal, Clind, Claudius, Zarestia e Flugel, revisar a fonte de origem antes de tratar a habilidade como canônica. Os nomes sugeridos são placeholders para o RPG.
- **Balanceamento:** os atributos iniciais foram normalizados pela raridade e os golpes receberam valores de partida. Os números são provisórios até haver dados de partidas; os traços das tabelas que não aparecem na lista de passivas já configuradas continuam sendo propostas para etapas futuras.

## Fontes e precisão do conteúdo

- A página oficial de personagens do anime foi consultada para confirmar perfis e traços gerais: [Re:Zero — Character](https://re-zero-anime.jp/tv/character/). Ela descreve, entre outros, o vínculo de Otto com animais, Meili como domadora de Mabeasts, a transformação e bênção de Garfiel, o vento de Crusch, a sorte de Priscilla, as curas de Minerva, as bestas de Daphne e a partilha de ferimentos dos trigêmeos.
- A página oficial não valida todos os personagens nem todos os nomes de golpes da proposta. Golpes marcados como sugestões são adaptações para o jogo, não transcrições de técnicas oficiais.
- A lista de candidatos e o primeiro conjunto de nomes vieram de [`catalogo-rezero-v5.html`](./catalogo-rezero-v5.html).
- As estruturas atuais de catálogo e combate estão em [`settings/rpg/personagens.json`](./settings/rpg/personagens.json), [`functions/rpgMaker.js`](./functions/rpgMaker.js), [`functions/rpgBattle.js`](./functions/rpgBattle.js) e [`docs/planejamento-rpg-dados-globais.md`](./docs/planejamento-rpg-dados-globais.md).
