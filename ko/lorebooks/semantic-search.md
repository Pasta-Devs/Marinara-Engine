# 로어북 시맨틱 검색

이 가이드에서는 로어북 시맨틱 검색을 설명합니다. 시맨틱 검색을 쓰면 로어북 항목이 정확한 키워드뿐 아니라 의미로도 활성화됩니다. 예를 들어 "sword"를 키로 둔 항목이 "blade"라고 적힌 메시지에도 일치할 수 있습니다. 같은 개념을 여러 다른 낱말로 표현하는 글을 쓴다면 이 기능을 사용하세요.

이 기능은 임베딩으로 동작합니다. 임베딩은 글의 의미를 담아낸 숫자 목록입니다. Marinara는 항목마다 임베딩을 하나씩 저장하며, 이를 벡터라고도 부릅니다. 임베딩을 만드는 작업을 벡터화라고 합니다. 채팅 중에는 Marinara가 최근 메시지를 임베딩한 다음 의미가 가장 가까운 항목을 찾습니다.

시맨틱 검색은 일치를 더해 줄 뿐이며, 키워드는 그대로 동작합니다. 예산을 적용할 때 키워드 일치와 시맨틱 일치의 우선순위는 같습니다. 그래서 일치한 항목이 모두 들어가지 못하면 항목의 **Order**(순서)가 어떤 항목을 추가할지 결정합니다.

## 시맨틱 검색 설정하기

먼저 임베딩 소스를 준비하고, **Vectors**(벡터) 스위치를 켠 다음, 벡터화를 실행해야 합니다.

### 1단계: 임베딩 소스 고르기

임베딩 소스는 텍스트를 벡터로 바꾸는 모델입니다. 세 종류가 있습니다.

| 소스 | 필요한 것 | 설정 방법 |
| --- | --- | --- |
| **Built-in model (embeddings)**(내장 모델, 임베딩) | 한 번 다운로드하면 됩니다. API 키 없이 내 컴퓨터에서 실행됩니다. | [내장 임베딩 모델 사용하기](../connections/local-model.md#use-the-built-in-embedding-model) |
| **Built-in model**(내장 모델) | 이미 다운로드한 내장 채팅 모델입니다. Lite 빌드에서는 숨겨집니다. | [내장 모델 설정](../connections/local-model.md) |
| 임베딩 모델이 설정된 모델 | 임베딩을 제공하는 서비스가 필요합니다. 모든 서비스가 제공하지는 않으며, 제공하지 않는 서비스라면 편집기가 임베딩에는 별도의 서비스를 쓰라고 안내합니다. | 아래 방법 1 |

대부분의 사용자에게는 **Built-in model (embeddings)**이 가장 간단한 선택입니다.

방법 1: 내 모델 중 하나에 설정한 임베딩 모델.

1. **Connections**(연결)를 열고 모델을 클릭해 **Edit model**(모델 편집)을 여세요.
2. **More**(더보기)를 클릭하고 **Semantic search (embeddings)**(시맨틱 검색)를 찾으세요.
3. `text-embedding-3-small` 같은 임베딩 모델 이름을 입력하세요. 이름을 잘 모르겠다면 서비스의 문서를 찾아보거나, 대신 내장 모델을 사용하세요.
4. 모델을 저장하세요.
5. 확인하려면 **Test embedding**(임베딩 테스트)을 클릭하세요. Marinara는 먼저 저장한 다음 짧은 샘플을 임베딩하고, "1536 dimensions" 같은 벡터 크기나 서비스가 반환한 오류를 보여 줍니다.

임베딩 요청을 다른 계정의 키와 주소로 보내려면 **Embedding provider**(임베딩 연결)에서 그 계정의 모델 하나를 고르세요. 기본값은 **Same as this provider**(이 연결과 동일)입니다. 고른 모델에 자체 임베딩 모델이 있으면 Marinara가 그 모델을 씁니다. 없으면 여기에 입력한 모델 이름을 씁니다.

방법 2: 내장 모델. **Connections → Built-in**(연결 → 내장)에서 **Built-in model (embeddings)**을 다운로드한 뒤 **Use for Embeddings**(임베딩에 사용)를 클릭하세요. [내장 임베딩 모델 사용하기](../connections/local-model.md#use-the-built-in-embedding-model)를 참고하세요. 내장 채팅 모델도 임베딩을 만들 수 있으며, 다운로드하면 선택기에 **Built-in model**로 나타납니다.

자체 설정이 없는 모든 모델에 소스 하나를 기본값으로 쓰려면 **Connections**를 열고 **Jobs**(작업) 탭의 **Embeddings**(임베딩)에서 고르세요. 모델에 직접 설정한 값이 계속 우선합니다. 기본 항목인 **Marinara's own search**(없음, 내장 로컬 모델)는 내장 모델을 대체 모델로 유지합니다.

### 2단계: Vectors 켜기

새 로어북은 **Create lorebook**(로어북 만들기) 창에서 **Vectors**(벡터)를 켜거나 **Settings → Advanced → Features**(설정 → 고급 → 기능)에서 **Vectors on for new lorebooks**(새 로어북의 벡터 활성화)를 켜지 않았다면 **Vectors**가 꺼진 상태로 시작합니다.

1. 로어북을 열고 **Overview**(개요) 탭에 그대로 머무르세요.
2. **Vectors**를 켜세요. 켜면 항목을 의미로도 찾을 수 있습니다. 끄면 키워드는 그대로 동작하고 로어북은 벡터화되지 않습니다.

**Vectors**가 꺼져 있는 동안에는 패널에 "Semantic search is disabled by the lorebook-level Vectors toggle."이라고 표시됩니다.

### 3단계: 항목 벡터화하기

1. **Semantic search (embeddings)** 패널의 드롭다운에서 소스를 고르세요. 첫 번째 선택지는 **No semantic search**(시맨틱 검색 없음)입니다. 그다음에는 다운로드한 내장 모델(**Built-in model (embeddings)**, **Built-in model** 순)이 나오고, 그 뒤로 조건을 만족하는 모델이 이어집니다.
2. **Vectorize N missing**(누락된 N개 벡터화)을 클릭하세요. 예를 들면 "Vectorize 5 missing"입니다.
3. 기다리세요. 칩에 "8/12 entries vectorized"처럼 진행 상황이 표시되고, 모두 끝나면 초록색으로 바뀝니다.

작동하지 않는 경우: 임베딩 모델이 설정된 모델이 하나도 없으면 패널에 "No connections with an embedding model configured. Set an Embedding Model on a connection first."라고 표시됩니다. 1단계를 마친 다음 다시 시도하세요.

## Semantic search (embeddings) 패널

**Vectors**를 켜면 **Overview** 탭에 패널이 나타나며, 다음 설정이 있습니다.

| 설정 | 하는 일 | 기본값 | 범위 |
| --- | --- | --- | --- |
| **Query Messages**(쿼리 메시지) | 검색에 쓸 최근 사용자 메시지 수입니다. 0이면 사용할 수 있는 메시지를 모두 씁니다. | 10 | 0에서 100까지 |
| **Score Threshold**(점수 임계값) | 항목이 활성화되는 데 필요한 유사도입니다. 값이 높을수록 엄격합니다. | 0.3 | 0에서 1까지 |
| **Vector Limit**(벡터 제한) | 이 로어북이 한 번의 답변에 의미로 추가할 수 있는 최대 항목 수입니다. | 10 | 1에서 100까지 |

**Include character context**(캐릭터 컨텍스트 포함)는 내 메시지와 별도로 최근 캐릭터 답변도 검색하고, 더 강한 일치를 남깁니다. 텍스트를 추가로 임베딩하며, 기본값은 꺼짐입니다. 이때 **Query Messages**는 캐릭터 답변에도 적용됩니다.

**Score Threshold**를 0.2처럼 낮게 두면 더 많은 항목이 통과하지만 엉뚱한 항목이 걸릴 수 있습니다. 0.5처럼 높게 두면 의미가 가까운 항목만 일치합니다. 기본값에서 시작하세요.

**Vector Limit**은 의미로 일치한 항목만 셉니다. 평소의 토큰 예산도 그대로 적용됩니다.

## 재벡터화, 삭제, 건너뛰기

- **Re-vectorize N entries**(항목 N개 재벡터화)는 모든 항목에 벡터가 있을 때 나타납니다. 확인을 거친 뒤 벡터를 전부 다시 만듭니다.
- **Re-vectorize all**(모두 재벡터화)은 일부 항목에만 벡터가 있을 때 나타납니다. 한 번에 전부 다시 만듭니다.
- **Delete vectors**(벡터 삭제)는 저장된 벡터만 지웁니다. 항목의 텍스트와 키워드는 그대로 남고, 키워드 일치도 계속 동작합니다.
- 항목의 **No Vector**(벡터 없음)를 켜면 그 항목을 건너뜁니다. 도움말에 따르면 일괄 벡터화가 이 항목을 건너뛰고 저장된 임베딩도 지웁니다. 이 항목은 키워드로는 계속 활성화됩니다.

### 임베딩 모델을 바꾼 뒤

저장된 벡터는 그 벡터를 만든 모델에 묶여 있습니다. 모델을 바꾼 뒤에는 **Re-vectorize N entries**나 **Re-vectorize all**을 사용해 모든 항목이 같은 모델을 쓰게 하세요. "누락된 항목만" 실행한 결과의 벡터 크기가 다르면 "Embedding dimensions changed. Use Re-vectorize all entries instead of only missing entries before switching embedding models."라는 메시지와 함께 거부됩니다.

채팅할 때 Marinara는 채팅 모델에 설정된 임베딩 모델이나 그 모델의 **Embedding provider** 모델로 메시지를 임베딩합니다. 채팅 모델에 둘 다 설정되어 있지 않으면 **Embeddings** 작업의 소스나 내장 모델을 씁니다. 다른 모델로 벡터화한 항목은 의미 일치 검색에서 건너뜁니다. **Embeddings** 기본 모델과 다른 모델로 벡터화한 항목이 있으면 패널이 개수와 함께 경고하고 해당 모델로 **Re-vectorize with**를 실행할 수 있게 합니다. 채팅에 쓰는 소스와 같은 소스로 벡터화하고, 모델을 바꿀 때마다 다시 벡터화하세요.

## 시맨틱 검색과 Knowledge Router

로어북이 벡터화되어 있으면 **Knowledge Router**(지식 라우터) 에이전트도 의미 일치를 써서 후보 목록을 만듭니다. 벡터가 없으면 키워드 일치만 사용합니다. [지식 소스: Retrieval 에이전트와 Router 에이전트](../agents/knowledge-sources.md)를 참고하세요.

## 관련 가이드

- [로어북 개요](overview.md)
- [AI 제공자에 연결하기](../connections/connecting-to-a-provider.md)
- [내장 모델 설정](../connections/local-model.md)
- [지식 소스: Retrieval 에이전트와 Router 에이전트](../agents/knowledge-sources.md)
