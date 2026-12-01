# 덕풍중 2027학년도 학생자치회 웹 앱 (Vercel)

학생은 로그인 없이 링크만 열면 쓰고, 선생님은 관리자 비밀번호로 내용을 관리합니다.

- 화면: `index.html` (정·부회장, 임원 신청, 임원 명단, 연간 계획, 축구대회, 대위원회, 단톡방 QR)
- 서버: `api/` 폴더 (Vercel이 자동으로 서버 함수로 실행)
  - `login.js` 관리자 로그인 (비밀번호는 Vercel 환경변수에만 있음)
  - `site.js` 화면 내용 읽기·저장
  - `apps.js` 임원 신청서 (학생 제출, 관리자 목록·상태·삭제)
  - `upload.js`, `qr.js` 단톡방 QR 이미지 올리기·보여 주기
- 저장 공간: Vercel Blob **비공개(private)** 저장소 하나 (글 내용과 QR 이미지 모두)

## 처음 한 번만 하는 설정

### 1. Vercel에 프로젝트 만들기
1. https://vercel.com 에 GitHub 계정으로 가입·로그인합니다.
2. **Add New → Project**를 누르고 저장소 `art2026dpdpmj`를 **Import** 합니다.
   (목록에 없으면 "Adjust GitHub App Permissions"에서 이 저장소 접근을 허용하세요.)
3. 설정 화면에서
   - **Root Directory**: `council` 로 바꿉니다. (저장소 맨 위의 다른 사이트와 섞이지 않게)
   - **Framework Preset**: `Other`
4. **Environment Variables**에 두 개를 넣습니다.
   - `ADMIN_ID` = 선생님 관리자 아이디
   - `ADMIN_PASSWORD` = 선생님 관리자 비밀번호 (8자 이상 권장)
   - `SESSION_SECRET` = 아무 긴 문자열 (예: 키보드로 막 친 30자 이상)
5. **Deploy**를 누릅니다.

### 2. 저장 공간 연결 (이걸 해야 내용이 저장됩니다)
1. 프로젝트의 **Storage** 탭 → **Create → Blob**을 고르고, 접근 방식은 **Private**로 만듭니다.
2. 이 프로젝트에 **Connect** 합니다. (환경변수 `BLOB_READ_WRITE_TOKEN`이 자동으로 생깁니다.)
3. **Deployments** 탭에서 가장 최근 배포의 `⋯ → Redeploy`를 누릅니다.

> 현재 설정: 프로젝트 `deokpung-council`, 저장소 `deokpung-council-data`(private) 연결 완료.

### 3. 확인
- 주소(예: `https://프로젝트이름.vercel.app`)를 열고 오른쪽 위 **관리자 모드**에서 아이디·비밀번호로 들어갑니다.
- 관리자 바에 "시험 모드: 저장소가 연결되지 않아…"라는 빨간 글씨가 보이면 2단계가 덜 된 것입니다.

## 코드 반영 브랜치
Vercel은 기본으로 `main` 브랜치를 실제 사이트로 배포합니다. 이 코드는 `claude/nice-clarke-tnq50d` 브랜치에 있으므로 둘 중 하나를 하세요.
- 이 브랜치를 `main`에 합치기(Pull Request 병합), 또는
- Vercel 프로젝트 **Settings → Environments → Production → Branch Tracking**에서 이 브랜치를 실제 사이트 브랜치로 지정

## 내 컴퓨터에서 시험하기
```bash
cd council
npm install
npm run dev
```
`http://localhost:3000` 을 열면 됩니다. 저장 공간 환경변수가 없으면 내용은 서버를 끌 때 사라집니다. 시험용 관리자 계정은 아이디 `teacher`, 비밀번호 `test1234`입니다.

## 알아 두기
- 임원 신청은 학번 하나당 한 장입니다. 처음 제출한 기기(브라우저)에서만 고칠 수 있고, 다른 기기에서 같은 학번으로 내면 막힙니다. 관리자는 목록에서 삭제·상태 변경을 할 수 있습니다.
- 신청서·관리자 메모는 비공개 저장소에만 있어 주소를 알아도 밖에서 볼 수 없습니다.
- 관리자 로그인은 12시간 유지되고, 관리자 바의 **로그아웃**으로 끝낼 수 있습니다. 비밀번호를 10분에 8번 넘게 틀리면 잠시 막힙니다.
- 축구 선수 명단의 주장 연락처는 관리자에게만 전달됩니다.
- 선생님 아이디·비밀번호를 바꾸려면 Vercel **Settings → Environment Variables**에서 `ADMIN_ID`, `ADMIN_PASSWORD`를 고치고 다시 배포하세요.
- 학생 관리자 계정(아이디·비밀번호)은 선생님이 관리자 바의 **학생 관리자 계정**에서 정합니다.
