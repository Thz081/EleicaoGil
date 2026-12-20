# EleicaoGil — sistema de votação escolar

EleicaoGil organiza a eleição presencial de representantes de turma e seus vices. O cadastro e a apuração ficam no painel administrativo. A votação acontece em uma tela de urna liberada pelo mesário com o PIN da turma.

## Áreas da aplicação

- **Urna:** seleção da turma, abertura por PIN, escolha da chapa, confirmação do voto e encerramento pelo mesário.
- **Aluno:** consulta às chapas e acesso à apuração da própria turma depois do encerramento.
- **Administração:** gestão de turmas e chapas, geração de PIN, configuração de senha de consulta, apuração e exportação em PDF.

O frontend usa React, TypeScript e Vite. A API usa Express e SQLite. A implantação com Docker separa o site da API e mantém os dados em um volume local. Para configurar e testar o ambiente, siga o [README](README.md).
