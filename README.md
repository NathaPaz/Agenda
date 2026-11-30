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

## Como publicar

O projeto já está conectado ao Cloudflare pelo GitHub (Workers › agenda › Settings › Build). Cada envio ao `main` publica sozinho.

Na primeira publicação, o Cloudflare cria o banco de dados `agenda-mapv`. No primeiro acesso, o próprio app cria as tabelas e as chaves das notificações. Não há segredo nenhum para configurar.

**O código de acesso** é criado por quem abrir o app primeiro, na tela de entrada. Os dois usam o mesmo código. Se um dia quiser trocá-lo, apague a linha `app_pin` da tabela `settings` no painel do D1 (Storage & Databases › D1 › agenda-mapv › Console):

```sql
DELETE FROM settings WHERE key = 'app_pin';
```

O próximo acesso pede um código novo.

**Opcional:** se preferir definir o código e as chaves você mesmo, use as variáveis `APP_PIN`, `VAPID_PUBLIC_KEY` e `VAPID_PRIVATE_KEY` (gere as chaves com `npm run chaves`). Quando existem, elas têm prioridade.

Para usar um domínio próprio, como `agenda.mapv.com.br`, vá em Workers › agenda › Settings › Domains.

**Requisito no iPhone:** iOS 16.4 ou mais novo, para receber notificações de app web.

## Instalar no iPhone (em cada um dos dois celulares)

1. Abra o endereço do app no **Safari**.
2. Toque em **Compartilhar** e escolha **Adicionar à Tela de Início**.
3. Abra o app pelo ícone.
4. Escolha quem usa aquele celular e digite o código de acesso. O primeiro a entrar cria o código.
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
npm install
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
