# YourBooks Web

Frontend Angular standalone, com rotas carregadas sob demanda, signals, formulários reativos e SCSS. O Catálogo usa os filtros repetidos e a paginação da API. A Digitalização abre o mesmo formulário do Catálogo para revisar os dados da capa. Configurações reúne os cadastros de categorias, autores e editoras.

## Rodar no Windows

A partir da raiz do YourBooks, execute a API em um terminal.

```powershell
.\run-local.ps1
```

Em outro terminal, execute o frontend.

```powershell
cd F:\Projects\YourBooks\frontend
.\run-local.ps1
```

Abra [YourBooks](http://localhost:4200). Com o Node.js 24.15 ou mais recente da linha 24 no PATH, você também pode executar `npm ci` e `npm start`. O proxy local encaminha `/api` para `http://localhost:5080`. Use `$env:YOURBOOKS_API_URL = 'http://localhost:5080'` para apontar a outra instância. O cadastro e o login usam as mesmas contas da API.

O acesso à câmera funciona em localhost ou HTTPS quando há permissão no navegador. Você também pode selecionar uma foto da galeria ou do Windows. A análise usa o Gemini configurado no backend. Quando a API localiza uma capa da edição na Open Library, o modal preenche a URL da foto para revisão. Você também pode informar uma URL no formulário.

Na tela Digitalizar, use um scanner em modo teclado para ler um código ISBN. A busca inicia automaticamente com Enter, Tab ou uma breve pausa ao fim da leitura. Também é possível digitar o ISBN e selecionar **Buscar ISBN**. Os dados da edição abrem no mesmo modal de revisão.

## Organização

| Pasta | Responsabilidade |
| --- | --- |
| `src/app/core` | Sessão, interceptador, contratos e acesso à API, resolução de cadastros |
| `src/app/features` | Login, catálogo, digitalização e configurações |
| `src/app/shared` | Navegação responsiva, modal de livros e componentes de interface compartilhados |
| `src/styles/_theme.scss` | Cores, fonte, espaçamento e outros tokens do tema |

O modal procura pelos nomes reconhecidos nos endpoints de categorias, autores e editoras. Ele marca correspondências claras, avisa quais nomes serão adicionados e cria os cadastros pendentes ao salvar o livro.

```powershell
npm test -- --watch=false
npm run build
```

## Railway

Configure o serviço web com raiz `/frontend`. O Caddy serve o Angular, escuta `PORT` e usa `API_UPSTREAM` para encaminhar `/api/*` à API privada. Veja as variáveis e os health checks dos dois serviços no [guia de deploy](../README.md#deploy-no-railway).

Para construir a imagem localmente a partir desta pasta.

```powershell
docker build -t yourbooks-web .
```
