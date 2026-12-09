# alice-i18n

Alice 생태계(Next.js · Dioxus · Expo 등) 공용 7개 언어(`ko`, `en`, `ja`, `zh`, `ru`, `fr`, `de`) 번역 JSON 원본 저장소입니다.

## 구조

- `locales.json`: 지원 로케일 순서 기준 (`["ko", "en", "ja", "zh", "ru", "fr", "de"]`)
- `messages/*.json`: 공용 번역 사전 (11개 네임스페이스)
- `plugins/*.json`: 플러그인별 번역 사전 (17개 플러그인)
- `scripts/validate.js`: Node.js/Bun 표준 라이브러리 검증 스크립트 (외부 의존성 없음)

## 검증

```sh
node scripts/validate.js
```

검사 항목:
1. `locales.json` 형식 및 7개 로케일 목록 확인
2. 모든 JSON 파일의 키가 7개 로케일 문자열(`len > 0`)을 모두 보유하는지 확인
3. 전체 파일(`messages/*.json`, `plugins/*.json`) 합산 중복 키 0건 확인
4. `{placeholder}` 집합이 7개 로케일 모두 일치하는지 확인

## 규칙

- 모든 번역 추가·수정은 이 저장소를 유일한 원본으로 합니다.
- 소비 프로젝트(`alice-dioxus` 등)는 로컬 폴더 위치와 무관하게 GitHub에서 JSON만 내려받아 커밋된 스냅샷으로 단독 빌드합니다.
