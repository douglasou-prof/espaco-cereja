# Espaço CEREJA — Sistema de Reservas

Aplicativo web (instalável no celular como PWA) para reserva de espaços do Espaço CEREJA, da Igreja Adventista do Sétimo Dia de Assis Chateaubriand (PR).

Membros com cadastro aprovado consultam a agenda, solicitam reservas de área e horário e acompanham a aprovação. Administradores liberam cadastros, aprovam ou recusam pedidos, registram ocorrências pós-uso e emitem relatórios.

## O que o sistema faz

- **Agenda** com visão mensal, filtro por área (Cozinha e Espaço Coberto, Quadra, Campo, Espaço Completo) e detalhe do dia.
- **Cadastro com aprovação**: todo novo membro entra como pendente e só acessa depois que um administrador libera.
- **Reserva com regras**: bloqueio de sobreposição no mesmo espaço e horário, garantido por restrição de exclusão no PostgreSQL.
- **Horários protegidos**: sexta 18h a sábado 19h, culto de quarta e culto de domingo (18h30 às 20h30) ficam indisponíveis para Campo, Quadra e Espaço Completo.
- **Convivência com o futebol**: quem reserva cozinha ou quadra fora desses horários escolhe se o campo fica liberado ou bloqueado no mesmo período.
- **Aviso de antecedência**: pedidos com menos de 3 dias mostram alerta, sem impedir o envio.
- **Termo de uso** com aceite registrado em data e hora.
- **Vistoria de chegada** com foto, para proteger o solicitante de danos anteriores.
- **Painel administrativo** com aprovação em um clique, anotações pós-uso, gestão de usuários, relatórios por mês/departamento/área, exportação CSV e impressão em PDF.
- **WhatsApp**: botões com mensagem pronta para avisar o administrador ou o solicitante.

## Tecnologia

Next.js 15 (App Router) com TypeScript e Tailwind CSS, Supabase (PostgreSQL, Auth, Storage e Row Level Security) e Vercel para publicação. PWA com manifest e service worker, instalável em Android e iPhone.

## Rodar localmente

```bash
pnpm install
cp .env.example .env.local   # preencha com as chaves do seu projeto Supabase
pnpm dev
```

Acesse http://localhost:3000.

Para gerar os ícones do aplicativo a partir do logotipo:

```bash
pnpm icons
```

## Banco de dados

As migrations ficam em `supabase/migrations` e devem ser aplicadas na ordem no SQL Editor do Supabase:

1. `0001_schema.sql` — tabelas, tipos, espaços, departamentos e regras de bloqueio.
2. `0002_functions.sql` — funções de criação/aprovação de reserva, calendário público e retenção.
3. `0003_rls.sql` — políticas de acesso por linha.
4. `0004_storage.sql` — bucket privado para fotos de vistoria.
5. `0005_contacts.sql` — dados públicos de contato e ajuste de privacidade.
6. `0006_cron.sql` — limpeza diária de dados antigos pelo pg_cron.

Testes das regras de negócio (PostgreSQL local):

```bash
psql -f supabase/tests/00_local_bootstrap.sql   # apenas para ambiente local
psql -f supabase/tests/01_rules_test.sql
```

## Variáveis de ambiente

| Variável | Uso |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL do projeto Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Chave pública usada no navegador |
| `CRON_SECRET` | Opcional, protege a rota `/api/cron` |
| `SUPABASE_SERVICE_ROLE_KEY` | Opcional, só para rodar a retenção também pela Vercel |

Nenhuma chave fica no código. No Supabase e na Vercel elas são configuradas como variáveis de ambiente.

## Administrador inicial

O e-mail definido em `app_settings.admin_emails` entra automaticamente como administrador aprovado no primeiro cadastro. O valor inicial é `douglasousa@hotmail.com` e pode ser alterado em **Painel → Ajustes**. Novos administradores são promovidos apenas por outro administrador, em **Painel → Usuários**.

## Manutenção automática

A limpeza de dados roda dentro do banco, com o pg_cron do Supabase: todo dia às 06:00 UTC, `enforce_retention()` apaga reservas mais antigas que o período configurado (2 anos por padrão).

A rota `/api/cron` roda uma vez por dia pela Vercel e faz uma leitura simples no banco, mantendo o projeto ativo e evitando a pausa por inatividade do plano gratuito.

O plano gratuito do Supabase oferece 500 MB de banco e 1 GB de arquivos, o que cobre com folga o uso de uma igreja local.

## Publicação

O projeto é publicado na Vercel com implantação automática a cada push na branch `main`. Antes da publicação em produção, o preview da Vercel serve para validação.

## Segurança

- RLS em todas as tabelas: membros veem apenas as próprias reservas; o calendário público expõe ocupação sem nomes, telefones ou departamentos de terceiros.
- Administradores identificados por papel (`admin`) no banco, com proteção contra autopromoção.
- Fotos de vistoria em bucket privado, com acesso restrito ao autor e aos administradores.
- Chaves de serviço apenas no servidor.

## Versão 1.9.1
- Agenda e telas deixam de "piscar": atualização automática agora acontece em segundo plano (sem mostrar carregamento), a cada 60 s e quando algo muda no banco.

## Versão 1.9.0
- Banco de dados migrado para a nova conta Supabase (projeto novo, sem trazer dados antigos).
- Administrador pode cancelar reserva já aprovada, com motivo obrigatório (aparece no histórico).
- Administrador pode reservar em horários/dias bloqueados.
- "Evento Particular de Membro" e "Evento Particular de pessoa da comunidade (não membro)": o formulário pede o nome de quem vai usar; depois de aprovada, a agenda pública mostra "Solicitado por: <nome>".
- Atualização automática das telas (reservas, agenda, bloqueios) sem precisar recarregar.
- Bloqueio "dia completo" vale para qualquer área.
- Correções: erro de tela em Minhas reservas e em Admin hoje.

## Versão 1.8.1

- Campo "Qual evento? (descreva)" quando departamento ou tipo de evento for "Outro"; o texto aparece na reserva, agenda e painel.
- Reservas aprovadas de "Evento Particular" mostram o nome de quem solicitou.
- Agenda, agenda pública, minhas reservas, painel admin e aviso de pendências atualizam em tempo real (e a cada 20 s como reserva).
- Banco migrado para o projeto euonyfqndibxqzgyofvh (conta IASD_Assis Chateaubriand); migração 0016.

## Versão 1.8.0
- Agenda: lista do dia no celular reorganizada (horário "até HH:mm", textos quebrando linha em vez de cortar).
- Agenda: reservas aprovadas de "Evento Particular" (membro ou pessoa da comunidade) mostram o nome de quem solicitou. Requer a migração 0015.

## Versão 1.7.5
- Tela de entrada: logo da igreja maior no painel azul.

## Versão 1.7.4
- Tela de entrada: removido o nome da igreja repetido acima do título (já consta no rodapé do painel).

## Versão 1.7.3
- Tela de entrada: painel azul redesenhado (logo, título, subtítulo, três destaques do sistema e endereço), ocupando o espaço de forma equilibrada.

## Versão 1.7.2
- Tela de entrada: título em duas linhas ("Gestão de Espaços" / "— Espaço CEREJA").

## Versão 1.7.1
- Tela de entrada: novo texto no painel azul ("Gestão de Espaços — Espaço CEREJA" + subtítulo) com título em branco, para melhor contraste e leitura.

## Versão 1.7.0
- **Aviso de pendências para administradores:** ao entrar no sistema, o administrador vê um aviso com o que precisa de análise: reservas aguardando aprovação, novos cadastros, pedidos de empréstimo e devoluções a avaliar. Dá para aprovar ou recusar ali mesmo (com motivo opcional), mandar WhatsApp para o membro e aceitar a devolução. Se fechar ("Ver depois"), fica um botão flutuante com o número de pendências, e o aviso volta a abrir no próximo login.
- **Correção:** novo bloqueio recorrente agora aparece na lista na hora (antes era salvo, mas a lista não atualizava por um erro no formulário).

## Versão 1.6.2
- Ajustes > Bloqueios recorrentes: o novo bloqueio agora pede **horário inicial e horário final** (antes era só início + quantidade de horas). Se o fim for antes do início (ex.: 20:00 às 02:00), o bloqueio termina no dia seguinte. Bloqueios antigos continuam funcionando.

## Versão 1.6.1
- Empréstimo: o membro informa **para qual evento** está pedindo (obrigatório) e, se for o caso, **qual ministério da igreja** (opcional, com sugestões: Ministério Jovem, Desbravadores, Aventureiros, Ministério da Mulher, etc.). Evento e ministério aparecem no pedido (membro e admin) e no relatório de ocorrência.
- Migração 0014 (somente aditiva): colunas `event_name` e `ministry` em `loans`.

## Versão 1.6.0
- **Controle de gastos (só administradores):** Admin > Gastos. Registra o que foi feito, categoria, data, valor pago, quem solicitou o serviço, fornecedor e observações. Lista por mês com total, exportação CSV e impressão.
- **Empréstimo de itens (função oculta):**
  - Admin > Empréstimos tem três abas: Pedidos, Liberações e Itens (catálogo).
  - O admin libera o acesso para um membro específico. Só então o item "Empréstimos" aparece no menu da conta dele.
  - O membro faz o pedido com itens, quantidades, data de retirada e data de entrega. Aprovação e recusa são feitas só por administradores.
  - Na retirada: foto obrigatória do que está sendo levado + termo de responsabilidade (item em perfeitas condições; defeito deve ser apontado antes da retirada).
  - Na entrega: marca "tudo em perfeito estado" ou "teve avaria" (com descrição obrigatória). O admin aceita ou não aceita, podendo registrar observação.
  - Se o admin não aceitar, é gerado um relatório de ocorrência (Salvar como PDF) com fotos, termo, relato e campos de assinatura para a comissão da igreja.
  - A liberação some sozinha quando o pedido é negado, cancelado ou o item é devolvido e aceito.
- Fotos ficam em bucket privado `emprestimos` (cada membro só acessa a própria pasta; admin vê todas).

## Versão 1.5.0
- Relatórios: período (mês atual, anterior, últimos 3 meses, ano, datas à escolha), horas de uso por departamento, área e mês, exportação "Resumo" e "Reservas" para Excel e impressão/PDF.
- Agenda pública (/agenda-publica): página só de leitura, sem dados pessoais, para compartilhar em grupos e redes sociais. Liga/desliga em Admin > Ajustes.
- Aviso no app: texto do administrador exibido no topo de todas as telas, com opção de data final.
- Suporte: "Fale com o suporte" no menu da conta e em "Sobre o sistema", abrindo WhatsApp com versão e aparelho já preenchidos. Número editável em Admin > Ajustes.

## Versão 1.4.1
- Rodapé em todas as telas com o nome de quem desenvolveu e a versão do sistema (link para "Sobre o sistema" no app).
- Tela de cadastro com a seção "Quem desenvolveu este sistema?" mostrando os dados completos do desenvolvedor, a cessão dos direitos e a igreja.

## Versão 1.4.0
- "Esqueci minha senha" na tela de login (link por e-mail) e redefinição de senha pelo administrador em Admin > Usuários.
- Aba "Hoje" no painel: uso em andamento, próximas reservas, chaves a entregar, pendentes do dia, bloqueios de hoje, vistorias e lembretes de amanhã por WhatsApp.
- Lembrete de reserva pelo WhatsApp para quem reservou (reservas dos próximos 3 dias).
- Bloqueios em datas específicas (feriado, manutenção, dia inteiro ou faixa de horário) em Admin > Ajustes.
- Lista de espera: ao tentar reservar horário ocupado ou bloqueado, o membro pode entrar na lista; ao cancelar/recusar uma reserva, a administração é avisada e avisa o membro por WhatsApp; o membro vê "Vaga liberada".
- Vistoria com foto agora é opcional e aparece para todas as reservas aprovadas (inclusive futuras); aviso para devolver as chaves da cozinha.

## Versão 1.3.0

- Administradores podem reservar horários e dias bloqueados (exceção administrativa marcada na reserva).
- Administradores podem criar usuários diretamente em Admin > Usuários (com senha provisória e envio por WhatsApp).
- Página "Sobre o sistema" (menu da conta) com dados do desenvolvedor e versão.

Desenvolvido voluntariamente por Douglas Barbosa Sousa (douglasousa@gmail.com), que cedeu todos os direitos à Igreja Adventista do Sétimo Dia.
- Bloqueios exibem horário inicial e final em todas as telas.
