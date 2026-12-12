# 마일로 frontend

크리스마스에 한꺼번에 열리는 친구들의 편지, 마일로의 웹 화면입니다. MVP는 크리스마스 1:N 마일섬만 다룹니다. (조직: pr-obably-fine, 영역 접두어 `FE`)

- 구조와 설계 이유, 확정이 필요한 것: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- 이 레포 규칙과 용어: [CLAUDE.md](CLAUDE.md)

## 로컬 실행

```bash
cp .env.example .env.local
npm install
npm run dev        # /api/* 는 DEV_API_ORIGIN(기본 localhost:8080)으로 프록시
```

## 배포

`dev`에 머지하면 GitHub Actions가 이미지를 ECR `hanmadi-frontend:<커밋 7자리>`로 올리고,
개발 서버(`dev.hanmadi.link`)에서 infra 레포의 `deploy.sh frontend <태그>`를 실행해 롤링으로 바꿔요. ([.github/workflows/deploy-dev.yml](.github/workflows/deploy-dev.yml))
