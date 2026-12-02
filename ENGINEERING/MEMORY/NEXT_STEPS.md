# Próximos passos
0000000000. Testar a Fase 5.5 (`room-video.js`) com 2 pessoas reais e o SW cj-v7→cj-v8 (roteiro no relatório); só então "push". Fase 5.6 só com autorização.
000000000. Testar a Fase 5.4 (VOIP em `room-voice.js`) com 2 pessoas reais (ouvir nos dois sentidos, mutar, negar mic, sair/entrar, filme junto) e o SW cj-v6→cj-v7; só então "push". Fase 5.5 só com autorização.
00000000. Testar manualmente a correção da prévia TMDB com 2 pessoas (derrubar sinalização ~10 s). Depois "push".
0000000. Fase 5.0–5.3 prontas; 5.4–5.7 (voz, vídeo/tela, anfitrião/convidado, boot) aguardam autorização e exigem sessão real com 2 pessoas. Fases 3, 4 e 5.0–5.3 sem commit ("push" quando quiser).
000000. (superado) Fase 5 só diagnóstico: aguardar autorização (etapas 5.0–5.3 sem WebRTC; 5.4–5.7 exigem sessão real com 2 pessoas). Sugerido: "push" das Fases 3 e 4 antes.
00000. Fases 3 e 4 prontas, sem commit ("push" quando quiser); autorizar Fase 5.
0000. Fase 3 pronta, sem commit ("push" quando quiser); autorizar Fase 4.
000. Fase 2 pronta, sem commit; autorizar Fase 3 (front). Ao fazer "push", conferir o primeiro deploy (src/ no bundle).
00. P1/B11 corrigido (aguarda commit "push"). Falta autorizar Fase 2.
0. Aprovar (ou ajustar) a Fase 1 da migração (ver `REPORTS/ARCHITECTURE_AUDIT.md`, seção 13).
0. S10 corrigido localmente; sobe com o "push" do usuário.
1. Usuário: conferir sala (aprovar/recusar, remover/bloquear, IP oculto) e dizer "push" para o que estiver só local.
2. Usuário: criar widget Turnstile e variáveis.
3. Decidir fase 0 do plano de refatoração (testes/CI/pastas) e custo da fase 5.
4. Correções rápidas S2 e S5 (cabeçalhos/CSP) — baixo risco.
