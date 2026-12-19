# Idiomas: português, inglês, espanhol (04/11) e francês (19/12)

Pedido do usuário: identificar a região do jogador pelo IP e trocar o idioma, com versões em espanhol e inglês além do
português, e uma opção no menu para mudar.

## Como escolhe o idioma

1. **Escolha do jogador** (menu principal, canto de baixo, 🌐; e Configurações → Idioma): fica salva e manda sempre.
2. **Região pelo IP** (primeira visita): `api/geo.js` é uma função da Vercel que devolve o país que a própria Vercel
   detecta (`x-vercel-ip-country`). Nada vai para serviços de terceiros e o IP não é guardado nem devolvido.
   Brasil, Portugal e países lusófonos → português; países hispânicos → espanhol; o resto → inglês.
3. **Sem região** (desenvolvimento local, rede bloqueada): o idioma do navegador (`navigator.languages`); sem pt/es/en,
   inglês. Enquanto `/api/geo` não responde (até 1,5 s) vale o último idioma detectado.

Salvo em `localStorage` (`nc.lang.v1`: `chosen` e `detected`). `src/i18n/index.ts` (`initI18n`, `useLangStore`).

## Como traduz

O jogo continua escrito em português no código. `src/i18n/en.ts` e `es.ts` são dicionários **texto em português →
tradução** (cerca de 3 mil entradas cada, carregados só para quem usa o idioma). `src/i18n/dom.ts` observa a página
(`MutationObserver`) e troca textos e os atributos `title`, `placeholder`, `aria-label` e `alt`, guardando o original
para voltar ao português ou trocar de idioma na hora. Mensagens que vêm do servidor (recusas de ordens, eventos, nomes
de prédios e tropas) passam pela mesma tradução, porque chegam à tela como texto.

`src/i18n/translate.ts` casa um texto de três formas:
- **exato**;
- **molde com lacunas**: a chave `Nível {0}: especialização` casa "Nível 3: especialização"; o que caiu em cada lacuna
  também é traduzido ("Pesquisa: Fazenda" → "Research: Farm"). Molde curto que começa por lacuna ("{0} de {1}") só
  aceita números nas lacunas, para não pegar frases inteiras;
- **partes**: listas com " · " e "número + nome" ("300 comida" → "300 food").

Sem tradução, o texto fica em português (nunca some). Não são traduzidos: o chat e os nomes dos jogadores
(`translate="no"`), o seletor de idioma e nomes próprios (cidades). Textos desenhados no 3D/canvas usam `t()` direto
(ex.: o painel do drone em primeira pessoa).

## Ao criar um texto novo

Escreva em português como sempre e acrescente a tradução nos dois dicionários (chave = texto em português; lacunas
`{0}`, `{1}`… na ordem do template). Para listar o que ficou sem tradução:

```bash
npx tsx scripts/i18n-faltando.ts
```

A lista inclui palavras iguais nos três idiomas (Hospital, Argentina, nomes de teclas); essas não precisam de entrada.

## O que não mudou

A documentação segue em português. Números usam vírgula decimal nos três idiomas na tela. O Guia do Comandante em PDF
existe em português, inglês e espanhol desde 21/11/2026 (`docs/guia/README.md`; o PDF em inglês usa ponto decimal); o
botão do Manual abre o do idioma da tela.

## Francês (19/12, 2.5.11)

Quarto idioma, pedido do responsável pelo projeto. `src/i18n/fr.ts` (`FR`) tem as mesmas chaves que o inglês e o
espanhol juntos (cerca de 4.400), traduzidas a partir do inglês; tratamento por "vous" e tipografia francesa (espaço
antes de `:` `;` `!` `?`, vírgula decimal, `15 %`). Nomes que valem para o francês: Centre de commandement, QG,
Ravitaillement (supplies), Mairie, Autoroute, Génie de combat, Bac à sable, Salle de crise, salon (sala), Trésor
national, Tireur d'élite (Franco Atirador), Guide du Commandant.

- **Região**: França, Bélgica, Luxemburgo, Mônaco, a África francófona (Senegal, Costa do Marfim, Camarões, Mali,
  Burkina Faso, Níger, Chade, Guiné, Benin, Togo, as duas Repúblicas do Congo, Gabão, Madagascar, República
  Centro-Africana, Burundi, Djibuti, Comores), Haiti e os territórios franceses (conjunto `FR` em `src/i18n/index.ts`).
  Suíça e Canadá ficam com o inglês (mais de uma língua oficial). Navegador `fr-*` também dá francês.
- **Guia em PDF**: ainda não existe em francês; o botão do Manual abre o inglês (`guideUrl`).
- **Vozes** (19/12, ElevenLabs `eleven_v4`): narrador do tutorial e avisos do assessor gravados em francês com a voz
  "Adrian Laurent - Audiobook Narrator" (sotaque parisiense; `VOICE_LANGS` no `AudioService`). Falta a narração dos
  capítulos 5 e 7 do tutorial (a geração falhou: a conta gratuita do ElevenLabs foi bloqueada no meio do lote); nesses
  passos fica só a legenda. O rádio das tropas segue em inglês (`RADIO_LANGS` sem `fr`; textos prontos em
  `assets/sfx/CATALOGO.md`, lote do francês). Para completar: gerar `fr-5-a.mp3`, `fr-7-a.mp3`, `radio-fr-a.mp3` e
  `radio2-fr-a.mp3`, rodar os scripts e acrescentar `fr` ao `RADIO_LANGS` e ao `SEGS`/`RADIO_LANGS` dos scripts.
- Texto novo na interface: acrescentar a tradução em `en.ts`, `es.ts` **e `fr.ts`**; `scripts/i18n-faltando.ts`
  aponta também o que falta só no francês.
