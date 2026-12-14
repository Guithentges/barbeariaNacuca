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
| `CLOUDINARY_URL` | no Render | Chave do Cloudinary (`cloudinary://...`). Com ela, preços, textos e fotos ficam salvos no Cloudinary. Sem ela, ficam na pasta `DATA_DIR`. |
| `SESSION_SECRET` | recomendada | Texto aleatório longo que assina o login. Sem ela, todo mundo é deslogado quando o servidor reinicia. |
| `DATA_DIR` | não | Pasta usada quando não há Cloudinary. Padrão: `./data`. |
| `PORT` | não | Porta do servidor. Padrão: `3000`. |

## Colocar no ar grátis (Render + Cloudinary)

O plano grátis do Render apaga os arquivos a cada reinício, por isso os dados e as fotos ficam no Cloudinary, que também é grátis.

1. **Cloudinary:** crie uma conta em https://cloudinary.com. No painel, em *Settings → API Keys*, copie o **API environment variable**, que começa com `cloudinary://`.
2. **Render:** crie uma conta em https://render.com entrando com o GitHub. Clique em *New → Blueprint* e escolha este repositório. O Render lê o `render.yaml` e pede:
   - `ADMIN_PASSWORD`: a senha do painel
   - `CLOUDINARY_URL`: o valor copiado no passo 1
3. Espere o deploy terminar. O site fica em `https://barbearia-nacuca.onrender.com` (ou num nome parecido).
4. **Manter acordado:** o plano grátis dorme depois de 15 minutos sem visitas. Crie uma conta em https://cron-job.org e um *cronjob* que acesse `https://SEU-SITE.onrender.com/healthz` a cada 10 minutos.

O Render publica a branch padrão do repositório (`main`). Para publicar outra branch, troque em *Settings → Branch*.

## Outras hospedagens

Em qualquer servidor com Node 18 ou mais novo: `npm ci --omit=dev && npm start`, com as variáveis acima. Sem `CLOUDINARY_URL`, aponte `DATA_DIR` para um disco que não seja apagado.

## Estrutura

```
server.js              rotas do site, da API e do painel
src/render.js          HTML da landing page
src/store.js           validação e gravação dos dados
src/storage.js         onde os dados ficam: disco local ou Cloudinary
src/auth.js            login por senha e cookie assinado
src/default-site.json  conteúdo inicial, usado até o primeiro "Salvar"
public/                CSS, JS e imagens do site
render.yaml            configuração do Render
admin/                 painel /admin
test/                  testes (npm test)
```
