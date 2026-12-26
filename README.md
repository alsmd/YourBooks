# YourBooks

API .NET 11 para organizar uma biblioteca pessoal. Cada conta tem seus próprios livros e categorias. O cadastro e o login retornam um JWT usado nas rotas da biblioteca.

## Rodar localmente no Windows

Tenha o SDK .NET 11.0.101 ou uma versão mais recente da linha 11 e um MongoDB acessível. Por padrão, a API usa o banco `yourbooks` em `127.0.0.1:27017`.

```powershell
# Defina a chave para habilitar a leitura de fotos.
$env:GEMINI_API_KEY = 'sua-chave-do-google-ai-studio'

# Defina a conexão somente se ela for diferente do MongoDB local padrão.
# $env:MONGO_URI = 'mongodb://127.0.0.1:27017/'

.\run-local.ps1
```

O script também encontra o SDK instalado em `%LOCALAPPDATA%\Microsoft\dotnet`. Se o SDK 11 já estiver no `PATH`, você pode executar diretamente.

```powershell
dotnet run --project src/YourBooks.Api
```

Abra [Swagger UI](http://localhost:5080/swagger). Em desenvolvimento, a API gera uma chave JWT a cada reinicialização se `Jwt__SigningKey` estiver vazia. Para reutilizar o token entre reinicializações, mantenha o mesmo valor dessa variável.

## Rodar com Docker

```powershell
Copy-Item .env.example .env
# Preencha GEMINI_API_KEY no .env para testar o reconhecimento.
docker compose up --build -d
```

O Swagger usa a porta 5080 e o MongoDB usa a porta 27018 no host. O volume `mongo-data` guarda os dados entre reinicializações. Se a API local já estiver na 5080, defina `YOURBOOKS_PORT=5081` no `.env`.

Para usar apenas o MongoDB do Compose com a API rodando no Windows.

```powershell
docker compose up -d mongo
$env:MONGO_URI = 'mongodb://127.0.0.1:27018/'
.\run-local.ps1
```

Para construir somente a imagem da API.

```powershell
docker build -t yourbooks-api .
```

## Deploy no Railway

Crie o MongoDB e dois serviços Docker no mesmo projeto e ambiente. Conecte os dois serviços ao mesmo repositório GitHub.

| Serviço | Root Directory | Dockerfile | Health check |
| --- | --- | --- | --- |
| `yourbooks-api` | `/` | `Dockerfile` | `/healthz` |
| `yourbooks-web` | `/frontend` | `Dockerfile` da pasta `frontend` | `/healthz` |

Use as seguintes variáveis no serviço **yourbooks-api**. O exemplo considera que o serviço do MongoDB se chama `mongodb`.

```dotenv
PORT=8080
ASPNETCORE_ENVIRONMENT=Production
MONGO_URI=${{mongodb.MONGO_URL}}
Mongo__DatabaseName=yourbooks
GEMINI_API_KEY=
Jwt__SigningKey=
```

Preencha `GEMINI_API_KEY` com sua chave do Gemini. Gere uma chave JWT estável de 32 bytes em Base64 e coloque em `Jwt__SigningKey`.

```powershell
[Convert]::ToBase64String([System.Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
```

Você também pode colocar uma URI completa do MongoDB em `MONGO_URI`. Exemplo de formato com credenciais fictícias.

```dotenv
MONGO_URI=mongodb://usuario:senha@mongodb.railway.internal:27017/?authSource=admin
```

No serviço **yourbooks-web**, configure as variáveis abaixo. O Caddy lê esses valores quando o contêiner inicia e encaminha `/api/*` para o endereço privado da API.

```dotenv
PORT=8080
API_UPSTREAM=http://${{yourbooks-api.RAILWAY_PRIVATE_DOMAIN}}:${{yourbooks-api.PORT}}
```

Gere o domínio público do frontend com a porta de destino `8080`. O navegador acessa o Angular e `/api/*` pelo mesmo domínio. O MongoDB e a API podem ficar na rede privada do Railway.

### Upload de capas

Para habilitar o upload, configure `bucket_access_key` e `bucket_secret_access_key` como variáveis do **backend** com as credenciais de leitura e escrita do bucket. O deploy usa o endpoint `https://t3.storageapi.dev`, a região `auto` e o bucket `adaptable-saddlebag-0158uw`. Para usar outro bucket, defina `BookCovers__BucketName`, `BookCovers__Endpoint` e `BookCovers__Region` no backend. Se o painel do bucket indicar URLs em estilo de caminho, defina `BookCovers__ForcePathStyle=true`.

O editor envia JPEG, PNG ou WebP de até 8 MiB pelo endpoint autenticado `POST /api/book-covers`. A prévia e o catálogo carregam a capa por uma URL do próprio aplicativo. Quem tiver o link da capa pode abri-lo, e as credenciais continuam no backend.

## Variáveis de ambiente

| Variável | Valor padrão ou uso |
| --- | --- |
| `MONGO_URI` | URI do MongoDB. Em produção, configure esta variável ou uma das alternativas abaixo. |
| `MONGO_URL`, `Mongo__ConnectionString` | Alternativas após `MONGO_URI`. Em desenvolvimento, a URI padrão aponta para `127.0.0.1:27017`. No Compose, o host padrão é `mongo`. |
| `Mongo__DatabaseName` | `yourbooks` |
| `PORT` | Porta HTTP da API quando definida. O contêiner usa `8080` por padrão. |
| `GEMINI_API_KEY` | Chave da API do Google Gemini. Habilita o reconhecimento de fotos. |
| `bucket_access_key`, `bucket_secret_access_key` | Credenciais de leitura e escrita para o bucket de capas. |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite`. Você pode selecionar `gemini-2.5-flash-lite`, o modelo principal do Sorcery, se sua conta tiver acesso. |
| `Jwt__SigningKey` | Chave Base64 de pelo menos 32 bytes. Obrigatória fora de `Development`. |
| `Jwt__LifetimeMinutes` | `60` |
| `Swagger__Enabled` | Use `true` para habilitar o Swagger fora de `Development`. |

Para gerar uma chave JWT no PowerShell 7, use `[Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))`.

## Testar no Swagger

1. Execute `POST /api/auth/register` com `email` e `password` de pelo menos oito caracteres. `POST /api/auth/login` aceita as mesmas credenciais.
2. Clique em **Authorize** no topo do Swagger ou no cadeado de uma rota protegida. Cole o campo `token` em **Value** e confirme em **Authorize**. O Swagger envia `Authorization: Bearer <token>` em todas as rotas protegidas.
3. Crie uma categoria com `POST /api/categories` e `{"name":"Fantasia"}`. Use o `id` retornado em `categoryIds` ao criar um livro.
4. Crie um livro com `POST /api/books`. O corpo mínimo é `{"title":"O Hobbit"}`. Os campos opcionais são `author`, `publisher`, `description`, `isRead`, `photoUrl` e `categoryIds`.
5. Em `POST /api/books/recognize`, selecione um arquivo JPEG, PNG ou WebP de até 8 MiB no campo `image`.
6. Em `POST /api/books/recognize/isbn`, envie um JSON como `{"isbn":"9780385472579"}`. O endpoint aceita ISBN-10 ou ISBN-13 e devolve os mesmos campos da identificação por foto.

Os reconhecimentos retornam `isbn` quando identificado. O Gemini pode sugerir uma URL direta da capa em `photoUrl`. O campo é opcional e a falta da imagem deixa os demais dados disponíveis.

As duas rotas também retornam `tokensUsed`, com o total informado pelo Gemini, ou `null` se o provedor não informar o consumo. Na consulta por ISBN, um resultado inconclusivo aciona uma segunda busca automática. Quando as duas chamadas informam o consumo, `tokensUsed` soma os dois valores.

O cadastro de livros aceita `isbn` opcional. Use `search` em `GET /api/books` para buscar por trecho do título ou ISBN e `isbn` para consultar um código exato, incluindo a forma equivalente ISBN-10 ou ISBN-13.

| Método e rota | Operação |
| --- | --- |
| `GET /api/books` e `GET /api/books/{id}` | Listar livros com filtros e paginação ou consultar um livro |
| `POST /api/books`, `PUT /api/books/{id}`, `DELETE /api/books/{id}` | Criar, substituir e excluir um livro |
| `GET /api/categories` e `GET /api/categories/{id}` | Listar e consultar categorias |
| `POST /api/categories`, `PUT /api/categories/{id}`, `DELETE /api/categories/{id}` | Criar, renomear e excluir uma categoria |
| `GET /api/authors`, `POST /api/authors`, `GET /api/authors/{id}`, `PUT /api/authors/{id}`, `DELETE /api/authors/{id}` | CRUD de autores |
| `GET /api/publishers`, `POST /api/publishers`, `GET /api/publishers/{id}`, `PUT /api/publishers/{id}`, `DELETE /api/publishers/{id}` | CRUD de editoras |
| `POST /api/books/recognize` | Obter uma sugestão de dados a partir de uma foto |
| `POST /api/books/recognize/isbn` | Identificar a edição pelo ISBN e sugerir dados para o cadastro |

O `PUT` substitui os dados do livro. Campos opcionais omitidos voltam aos valores padrão. Livros e categorias de outra conta retornam `404`. Uma categoria excluída deixa de aparecer nos livros associados.

Na listagem de livros, use `author`, `publisher` e `categories` para buscar trechos dos nomes. Repita um parâmetro para aceitar qualquer um dos valores dentro daquele filtro. A busca combina os filtros de tipos diferentes. Os nomes são comparados sem distinção entre maiúsculas e minúsculas, e os espaços nas extremidades dos filtros são descartados.

Por exemplo, `GET /api/books?author=tolkien&author=lewis&publisher=harper&publisher=rocco&categories=fantasia&categories=aventura&page=1&pageSize=10`. A resposta inclui `items`, `page`, `pageSize`, `totalItems` e `totalPages`. O padrão é a primeira página com 20 livros. O limite é 100 livros por página.

As listagens de autores, editoras e categorias aceitam `?name=trecho` com a mesma comparação por nome. Para criar um autor ou uma editora, envie `{"name":"Nome"}` ao respectivo endpoint. Os cadastros são separados por conta e os campos `author` e `publisher` dos livros recebem texto.

O reconhecimento usa o mesmo fluxo do Sorcery, enviando o prompt e a foto em Base64 ao Gemini. `author` e `publisher` retornam `null` quando a foto não permite confirmar o nome. As categorias sugeridas são nomes. Para salvar o livro, procure os cadastros já existentes e envie os IDs das categorias em `POST /api/books`. Os cadastros da conta com o mesmo nome após normalizar letras, acentos e pontuação retornam conflito, incluindo variações de iniciais como `J.R.R Tolkien` e `J R R Tolkien`.

```json
{
  "title": "O Hobbit",
  "description": "Bilbo Bolseiro embarca em uma jornada com um grupo de anões.",
  "author": "J. R. R. Tolkien",
  "publisher": "HarperCollins",
  "photoUrl": null,
  "categories": ["Fantasia", "Aventura"]
}
```

## Estrutura

| Projeto | Responsabilidade |
| --- | --- |
| YourBooks.Domain | Entidades e regras de negócio |
| YourBooks.Application | Casos de uso com pastas `Models` e `Handlers` por funcionalidade. Interfaces de acesso a dados e serviços. |
| YourBooks.Infrastructure | Persistência e índices do MongoDB, hash de senhas e integração com Gemini |
| YourBooks.Api | Controllers, autenticação JWT, configuração, tratamento de erros e Swagger |
