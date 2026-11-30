# Agenda Pastoral — Nathan e Lorrana

Agenda compartilhada do casal pastoral, com compromissos da igreja e da família, para instalar no iPhone como app.

- **Duas raias:** cada dia mostra a coluna do Nathan e a da Lorrana. O que vocês fazem juntos ocupa as duas.
- **Registro rápido:** escreva como você fala, por exemplo `culto quinta 19h30 toda semana @ templo`.
- **Notificações no iPhone,** mesmo com o app fechado:
  - lembretes antes de cada compromisso, com o padrão de cada tipo (culto: 2h e 30 min antes; aconselhamento: 30 min antes)
  - resumo do dia às 7h e prévia de amanhã às 21h30
  - aviso quando um de vocês marca algo para o outro
- **Popup na tela** quando chega a hora, com a opção “Lembrar em 10 min”.
- Funciona sem internet: mostra a última versão que foi salva.

## O que você vai precisar

- Uma conta Cloudflare (o plano gratuito serve) e uma conta GitHub
- Node.js 18 ou mais novo no computador
- iPhone com iOS 16.4 ou mais novo (necessário para receber notificações de app web)

## Como publicar (uma vez só, cerca de 10 minutos)

```bash
npm install
npx wrangler login
```

**1. Crie o banco de dados**

```bash
npx wrangler d1 create agenda-mapv
```

Copie o `database_id` que aparecer e cole no `wrangler.toml`.

**2. Gere as chaves das notificações**

```bash
npm run chaves
```

- Cole a chave **pública** no `wrangler.toml`, no campo `VAPID_PUBLIC_KEY`.
- Troque o e-mail em `VAPID_SUBJECT` pelo seu.
- Guarde a chave **privada** para o próximo passo.

**3. Defina os segredos**

```bash
npx wrangler secret put VAPID_PRIVATE_KEY   # cole a chave privada
npx wrangler secret put APP_PIN             # invente um código de acesso para vocês dois
```

**4. Crie as tabelas e publique**

```bash
npm run db:criar
npm run publicar
```

Ao final, o Wrangler mostra o endereço do app, algo como `https://agenda-mapv.SEU-USUARIO.workers.dev`. Se quiser um domínio próprio, por exemplo `agenda.mapv.com.br`, adicione em Cloudflare › Workers › agenda-mapv › Settings › Domains.

Para publicar direto pelo GitHub: suba este projeto para um repositório e, no painel da Cloudflare, conecte o Worker ao repositório (Workers › agenda-mapv › Settings › Build). A partir daí, cada envio de código publica sozinho. Os segredos continuam configurados na Cloudflare e nunca vão para o GitHub.

## Instalar no iPhone (em cada um dos dois celulares)

1. Abra o endereço do app no **Safari**.
2. Toque em **Compartilhar** e escolha **Adicionar à Tela de Início**.
3. Abra o app pelo ícone.
4. Escolha quem usa aquele celular e digite o código de acesso.
5. Vá em **Ajustes › Ativar notificações** e aceite. Uma notificação de teste chega na hora.

## Registro rápido: o que o app entende

| Você escreve | O app entende |
|---|---|
| `hoje`, `amanhã`, `depois de amanhã`, `quinta`, `próxima segunda`, `dia 5`, `12/12`, `7 de dezembro` | dia |
| `19h`, `19h30`, `19:30`, `às 7 da noite`, `meio-dia`, `15h às 16h30` | horário (com fim) |
| `juntos`, `nós dois`, `com Lorrana`, `pra Lorrana`, `pra mim`, `pra ela` | quem vai |
| `toda quinta`, `toda semana`, `a cada 15 dias`, `todo mês`, `todo ano` | repetição |
| `lembrar 1h antes`, `avisar 1 dia e 2h antes`, `sem lembrete` | lembretes |
| `@ Templo sede` ou `local: Templo sede` | local |

O tipo (culto, célula, reunião, aconselhamento, visita, ministração, pessoal, família) é reconhecido pelas palavras. Culto sem “quem” definido já entra como de vocês dois.

### Usando a Siri

No app Atalhos, crie um atalho chamado **“Agendar”** com duas ações:

1. **Ditar texto**
2. **Abrir URL** com `https://SEU-ENDERECO/?q=` seguido do *Texto ditado*

Depois é só dizer: *“E aí Siri, Agendar”* → *“reunião com obreiros amanhã às 20h”*. O app abre com o compromisso pronto; basta tocar em Salvar.

## Testar no computador

```bash
cp .dev.vars.exemplo .dev.vars   # preencha com as chaves geradas
npm run dev
```

Para simular o horário dos lembretes, abra `http://localhost:8787/__scheduled`.

## Estrutura

```
public/            app (HTML, JS, service worker, ícones)
  js/shared.js     interpretação do texto, repetição, mensagens (usado no app e no servidor)
  js/app.js        telas e interação
  sw.js            modo sem internet e notificações
src/worker.js      API, lembretes a cada minuto, resumos
src/push.js        envio de notificações (Web Push)
schema.sql         tabelas do banco D1
```

Horário fixo de Brasília (UTC−3). Se um dia o horário de verão voltar, ajuste `TZ_OFFSET_MIN` em `public/js/shared.js`.
