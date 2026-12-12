# Barbearia Nacuca

Landing page da Barbearia Nacuca (Casa Caiada, Olinda) com painel de administração em `/admin`.

- **Site** (`/`): gerado no servidor a partir dos dados salvos, então o Google já recebe o HTML completo.
- **Painel** (`/admin`): protegido por senha. Pelo painel dá para:
  - editar serviços: nome, preço, duração e descrição; adicionar, remover, reordenar e destacar
  - enviar fotos para a galeria, com legenda e ordem (sem fotos, a galeria some do site)
  - trocar a foto principal do topo
  - editar WhatsApp, telefone, Instagram, endereço, horários, textos, diferenciais e a nota no Google

## Rodar localmente

```bash
npm install
ADMIN_PASSWORD=uma-senha-forte npm start
```

Abra http://localhost:3000 e http://localhost:3000/admin.

## Variáveis de ambiente

| Variável | Obrigatória | Para que serve |
| --- | --- | --- |
| `ADMIN_PASSWORD` | sim | Senha do painel. Sem ela, o login fica desativado. |
| `SESSION_SECRET` | recomendada | Texto aleatório longo que assina o login. Sem ela, todo mundo é deslogado quando o servidor reinicia. |
| `DATA_DIR` | em produção | Pasta onde ficam `site.json` e as fotos enviadas. Padrão: `./data`. |
| `PORT` | não | Porta do servidor. Padrão: `3000`. |

## Deploy

O painel grava dados em disco, então a hospedagem precisa de **armazenamento persistente**. Sem isso, preços e fotos se perdem a cada deploy ou reinício.

- **Railway**: crie o serviço a partir deste repositório, adicione um *Volume* montado em `/data` e defina `DATA_DIR=/data`.
- **Render**: Web Service com *Persistent Disk* montado em `/data` e `DATA_DIR=/data`. O disco só existe nos planos pagos.
- **VPS**: `npm ci && npm start`, de preferência com pm2 ou systemd e um proxy HTTPS (Caddy ou Nginx).

Em todos os casos, defina `ADMIN_PASSWORD` e `SESSION_SECRET` e use HTTPS.

## Estrutura

```
server.js              rotas do site, da API e do painel
src/render.js          HTML da landing page
src/store.js           leitura, validação e gravação dos dados
src/auth.js            login por senha e cookie assinado
src/default-site.json  conteúdo inicial, usado até o primeiro "Salvar"
public/                CSS, JS e imagens do site
admin/                 painel /admin
test/                  testes (npm test)
```
