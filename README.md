# Barbearia Nacuca

Landing page da Barbearia Nacuca (Casa Caiada, Olinda). Site estático: HTML, CSS e um pouco de JavaScript, sem servidor e sem etapa de build.

## Estrutura

```
index.html     todo o conteúdo do site
css/site.css   estilos
js/site.js     menu do celular, animações e foto ampliada
images/        logo e fachada
vercel.json    cabeçalhos de cache e segurança na Vercel
```

## Ver no computador

Abra o `index.html` no navegador, com dois cliques. O mapa do Google só carrega com internet.

## Editar o conteúdo

Tudo está no `index.html`:

- **Preços e serviços:** procure por `class="servico"`. Cada serviço é um bloco `<article>` com nome, preço, descrição e duração. Para o selo "Mais pedido", use `class="servico servico--destaque"`.
- **Horários, endereço e telefone:** procure por `Onde estamos`. O horário também aparece no topo, logo abaixo do título.
- **WhatsApp:** hoje os botões "Agendar" levam ao Instagram (`https://ig.me/m/barbearianacuca`). Para mandar ao WhatsApp, troque esses links por `https://wa.me/5581XXXXXXXXX?text=Olá!%20Quero%20agendar%20um%20horário.`, com o número completo.
- **Fotos:** há uma seção de galeria comentada no `index.html` (procure por `FOTOS:`). Coloque as fotos em `images/galeria/` e siga as instruções do comentário.

## Publicar na Vercel (grátis)

1. Crie uma conta em https://vercel.com entrando com o GitHub.
2. Clique em **Add New → Project** e importe este repositório.
3. Em *Framework Preset*, deixe **Other**. Não precisa de build command nem de output directory.
4. Clique em **Deploy**.

A cada `git push` na branch publicada, a Vercel atualiza o site sozinha.
