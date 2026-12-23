# Buraco · placar

Roda inteiro no celular: tira a foto, lê as cartas, calcula pelas regras da casa e guarda o placar. Sem computador, sem internet.

O botão **Jogadores**, no alto, muda os nomes e a quantidade de participantes (de 2 a 8) sem perder o placar.
Marcando **Dupla** numa linha, os dois parceiros viram uma coluna só: batida e morto contam uma vez para a dupla, e a mão dos dois entra como desconto.

## Buraco ou Tranca

O seletor **Buraco | Tranca**, no alto, troca a forma de contar. Vale para a rodada em aberto e para as próximas; as rodadas já fechadas ficam como foram contadas.

Conta da tranca usada aqui (constantes em `TRANCA`, em `www/regras.js`):

- Toda carta vale 10, na mesa e na mão. O 2 é sempre curinga.
- Jogo é sequência do mesmo naipe, do 4 ao Ás (o Ás só depois do Rei), ou trinca (cartas do mesmo valor). O 3 não entra em jogo.
- Canastra (7 cartas ou mais): limpa 200, suja 100.
- 3 vermelho na mesa: +100 cada se o participante tem canastra, −100 cada se não tem.
- Todo 3 que fica na mão, vermelho ou preto, desconta 100.
- Batida +100. Sem morto −100.

## Instalar no Android

No celular, abra **https://github.com/Leonardonoy/buraco/releases/latest/download/buraco.apk** e toque no arquivo baixado. Na primeira vez o Android pede para liberar a instalação por aquele navegador.

## Abrir pelo navegador (Android ou iPhone)

**https://leonardonoy.github.io/buraco/**

Precisa ligar uma vez: *Settings › Pages › Branch: `gh-pages` › Save*. Depois, no Chrome, *Instalar app*; no Safari do iPhone, *Compartilhar › Adicionar à Tela de Início*. Fica com ícone, tela cheia e funciona sem internet depois da primeira abertura.

## Como o APK é gerado

A cada envio para o ramo `main`, o fluxo **Gerar APK** (aba *Actions*) testa as regras, publica a versão web, compila o APK e o coloca em *Releases*. Leva alguns minutos.

### Assinatura fixa

Sem assinatura fixa, cada APK sai com uma assinatura diferente e é preciso desinstalar o anterior antes de instalar o novo (o placar se perde). Para o novo instalar por cima do antigo, crie dois segredos em *Settings › Secrets and variables › Actions*:

- `CHAVE_B64`: o arquivo da chave em base64 (`base64 -w0 buraco.keystore`).
- `CHAVE_SENHA`: a senha da chave.

A chave é criada uma vez com `keytool -genkeypair -keystore buraco.keystore -storetype PKCS12 -alias buraco -keyalg RSA -keysize 2048 -validity 10000`. Guarde o arquivo e a senha: sem eles não dá para atualizar por cima.

## O que tem aqui

- `www/`: o app. `index.html` (tela), `regras.js` (pontuação), `leitura.js` + `moldes.js` (leitura das cartas), `sw.js` e `manifest.webmanifest` (uso sem internet e instalação pelo navegador).
- `android/`: projeto Android (Capacitor 8) que embrulha a pasta `www`.
- `.github/workflows/apk.yml`: o fluxo que compila e publica.
- `testes/`: confere o `regras.js` contra o motor original em Python (buraco) e contra casos feitos à mão (tranca).

## Avisos

- **Regras:** ficam em `REGRAS`, no começo de `www/regras.js`. Suposições: A a A só vale 1.000 se for limpa; lavadeira com 2 conta como suja; grupo marcado como jogo que não forma sequência conta como mão.
- **Leitura:** boa de perto (uma foto por jogador, de cima), fraca na mesa inteira. Os moldes saíram de um baralho Copag 139.
- **Placar:** fica guardado no aparelho. Desinstalar o app apaga o placar.
