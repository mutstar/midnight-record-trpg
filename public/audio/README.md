# 자정기록 · BGM 오디오 폴더

자정기록은 5가지 무드별 **총 13곡 클래식 플레이리스트**를 **클래식 어레인지 MP3**와 **내장 8비트 클래식 칩튠 신스(`public/bgm.js` + `public/bgm-scores.js`)** 두 가지 음원으로 모두 지원합니다.
헤더 음악 버튼 호버 팝오버 또는 방 설정 모달에서 **어레인지 / 8비트** 모드를 즉시 전환할 수 있으며, 설정은 브라우저(`localStorage`)에 저장됩니다.

## 13곡 트랙별 어레인지 파일 매핑

| 파일명 | 무드 | 원곡 모티브 |
| :--- | :--- | :--- |
| `calm-satie.mp3` | 평온·대기 | 에릭 사티 〈짐노페디 1번〉 |
| `calm-debussy.mp3` | 평온·대기 | 드뷔시 〈달빛〉 |
| `calm-chopin.mp3` | 평온·대기 | 쇼팽 〈녹턴 Op.9 No.2〉 |
| `mystery-beethoven.mp3` | 추리·단서 | 베토벤 〈월광 소나타 1악장〉 |
| `mystery-chopin.mp3` | 추리·단서 | 쇼팽 〈빗방울 전주곡 Op.28 No.15〉 |
| `tense-bach.mp3` | 긴박·위기 | 바흐 〈관현악 모음곡 2번 BWV 1067 서곡〉 |
| `tense-grieg-king.mp3` | 긴박·위기 | 그리그 〈산왕의 궁전에서〉 |
| `tense-grieg-conc.mp3` | 긴박·위기 | 그리그 〈피아노 협주곡 A단조 1악장〉 |
| `horror-handel.mp3` | 공포·괴이 | 헨델 〈파사칼리아 HWV 432〉 |
| `horror-saintsaens.mp3` | 공포·괴이 | 생상스 〈죽음의 무도 Op.40〉 |
| `otherworld-aquarium.mp3` | 이계·초현실 | 생상스 〈동물의 사육제: 수족관〉 |
| `otherworld-sugarplum.mp3` | 이계·초현실 | 차이콥스키 〈사탕요정의 춤〉 |
| `otherworld-neptune.mp3` | 이계·초현실 | 홀스트 〈행성: 해왕성〉 |

## 커스텀 음원 교체 안내
- 개별 트랙은 위 파일명(`.mp3`, `.ogg`, `.wav`)으로 교체하면 무드별 비연속 랜덤 순환이 유지됩니다.
- 무드 단위 단일 파일(`calm.mp3`, `mystery.mp3`, `tense.mp3`, `horror.mp3`, `otherworld.mp3`)도 하위 호환으로 지원됩니다.
- 특정 트랙의 오디오 파일이 없거나 재생에 실패하면 자동으로 내장 8비트 클래식 신스로 폴백됩니다.
