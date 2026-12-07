export const languages = {
  "zh-CN": "简体中文", "zh-TW": "繁體中文", en: "English", ja: "日本語",
  de: "Deutsch", es: "Español", ko: "한국어",
};

const keys = (
  "overview conversation today lifetime threads archived active all recent highest search empty noMatch refresh loading error " +
  "input cached output reasoning total latest inProgress ended history previous next unknownModel unnamed " +
  "choose bind current link indexOnly shares shareOf appearance language preset frosted customColors save saved reset " +
  "host dusk ocean forest custom preview readOnly surfaces text accents chart invalidId noLocal unknown " +
  "background card list control hover border shadow primary secondary number linkColor focus heroStart heroEnd " +
  "todayAccent historyAccent modelBlue modelTeal modelOchre modelPlum modelRose modelSlate chartColor " +
  "trends range7 range30 allModels periodTotal peak dailyUsage selectDate dayThreads dayTurns noDayUsage unassignedTurn backgroundUsage " +
  "saveError retrySave"
).split(" ");

const rows = {
  "zh-CN": [
    "Token 用量|对话用量|今日总用量|历史累计|各对话用量|已归档|未归档|全部|最近活动|用量最多|搜索对话或模型|暂无对话用量|没有匹配的对话|刷新|正在读取…|暂时无法读取用量",
    "输入|缓存|输出|推理|总量|最近一轮|进行中|已结束|历史轮次|上一页|下一页|未知模型|未命名对话",
    "切换对话|查看|当前对话|粘贴对话链接或 ID|来自会话索引|会话占比|占历史累计|外观|界面语言|主题预设|磨砂卡片|自定义颜色|保存|已保存|重置",
    "跟随 Codex|暮紫|深海|松林|自定义|实时预览|浏览器预览仅供查看|界面表面|文字|强调色与模型|会话图表|请输入有效的对话链接或 ID|暂无本地用量|未知",
    "背景|卡片|会话列表|控件|悬停|边框|阴影|正文|次要文字|用量数字|链接|焦点|渐变起点|渐变终点|今日强调色|历史强调色|蓝色模型|青色模型|琥珀色模型|紫色模型|粉色模型|灰色模型|图表颜色",
    "用量趋势|近 7 天|近 30 天|全部模型|区间累计|峰值日|每日用量|选择日期|当日会话|当日轮次|这一天没有匹配的用量记录|未关联轮次|后台调用",
    "外观已应用，保存失败|重试保存",
  ],
  "zh-TW": [
    "Token 用量|對話用量|今日總用量|歷史累計|各對話用量|已封存|未封存|全部|最近活動|用量最多|搜尋對話或模型|暫無對話用量|沒有相符的對話|重新整理|讀取中…|暫時無法讀取用量",
    "輸入|快取|輸出|推理|總量|最近一輪|進行中|已結束|歷史輪次|上一頁|下一頁|未知模型|未命名對話",
    "切換對話|查看|目前對話|貼上對話連結或 ID|來自工作階段索引|對話占比|占歷史累計|外觀|介面語言|主題預設|磨砂卡片|自訂色彩|儲存|已儲存|重設",
    "跟隨 Codex|暮紫|深海|松林|自訂|即時預覽|瀏覽器預覽僅供查看|介面表面|文字|強調色與模型|對話圖表|請輸入有效的對話連結或 ID|暫無本機用量|未知",
    "背景|卡片|對話清單|控制項|游標停留|框線|陰影|正文|次要文字|用量數字|連結|焦點|漸層起點|漸層終點|今日強調色|歷史強調色|藍色模型|青色模型|琥珀色模型|紫色模型|粉色模型|灰色模型|圖表色彩",
    "用量趨勢|近 7 天|近 30 天|所有模型|區間累計|峰值日|每日用量|選擇日期|當日對話|當日輪次|這一天沒有相符的用量紀錄|未關聯輪次|背景呼叫",
    "外觀已套用，儲存失敗|重試儲存",
  ],
  en: [
    "Token usage|Conversation usage|Today|All-time usage|Conversations|Archived|Unarchived|All|Most recent|Highest usage|Search conversations or models|No conversation usage yet|No matching conversations|Refresh|Loading usage…|Could not load usage",
    "Input|Cached|Output|Reasoning|Total|Latest turn|In progress|Ended|Turn history|Previous|Next|Unknown model|Untitled conversation",
    "Switch conversation|View|Current conversation|Paste a conversation link or ID|From the session index|Conversation shares|of all-time usage|Appearance|Language|Theme|Frosted cards|Custom colors|Save|Saved|Reset",
    "Follow Codex|Dusk|Ocean|Forest|Custom|Live preview|Read-only browser preview|Surfaces|Text|Accents and models|Conversation chart|Enter a valid conversation link or ID|No local usage|Unknown",
    "Background|Card|Conversation list|Control|Hover|Border|Shadow|Primary text|Secondary text|Usage values|Link|Focus|Gradient start|Gradient end|Today accent|History accent|Blue model|Teal model|Amber model|Purple model|Pink model|Gray model|Chart color",
    "Usage trends|Last 7 days|Last 30 days|All models|Period total|Peak day|Daily usage|Select date|Chats that day|Turns that day|No matching usage recorded that day|Unassigned turn|Background calls",
    "Appearance applied. Could not save.|Retry saving",
  ],
  ja: [
    "トークン使用量|会話の使用量|今日の使用量|累計使用量|会話一覧|アーカイブ済み|未アーカイブ|すべて|最近のアクティビティ|使用量が多い順|会話またはモデルを検索|会話の使用量がありません|一致する会話がありません|更新|使用量を読み込み中…|使用量を取得できません",
    "入力|キャッシュ|出力|推論|合計|直近のターン|進行中|終了|ターン履歴|前へ|次へ|不明なモデル|無題の会話",
    "会話を切り替え|表示|現在の会話|会話リンクまたは ID を貼り付け|セッション索引から取得|会話別の割合|累計に占める割合|外観|表示言語|テーマ|すりガラス風カード|カスタムカラー|保存|保存済み|リセット",
    "Codex に合わせる|夕暮れ|深海|森林|カスタム|ライブプレビュー|閲覧専用のブラウザープレビュー|画面要素|テキスト|アクセントとモデル|会話グラフ|有効な会話リンクまたは ID を入力してください|ローカル使用量がありません|不明",
    "背景|カード|会話一覧|コントロール|ホバー|枠線|影|本文|補足テキスト|使用量の数値|リンク|フォーカス|グラデーション開始|グラデーション終了|今日のアクセント|履歴のアクセント|青のモデル|青緑のモデル|琥珀色のモデル|紫のモデル|ピンクのモデル|灰色のモデル|グラフの色",
    "使用量の推移|過去 7 日間|過去 30 日間|すべてのモデル|期間の合計|ピーク日|日別使用量|日付を選択|当日の会話|当日のターン|該当する使用記録がありません|ターン未割り当て|バックグラウンド呼び出し",
    "外観を適用しましたが、保存できませんでした|保存を再試行",
  ],
  de: [
    "Tokenverbrauch|Verbrauch im Chat|Heute|Gesamtverbrauch|Chats|Archiviert|Nicht archiviert|Alle|Neueste Aktivität|Höchster Verbrauch|Chats oder Modelle suchen|Noch keine Verbrauchsdaten|Keine passenden Chats|Aktualisieren|Verbrauch wird geladen…|Verbrauch konnte nicht geladen werden",
    "Eingabe|Cache|Ausgabe|Schlussfolgern|Summe|Letzter Durchlauf|Läuft|Beendet|Verlauf|Zurück|Weiter|Unbekanntes Modell|Unbenannter Chat",
    "Chat wechseln|Anzeigen|Aktueller Chat|Chatlink oder ID einfügen|Aus dem Sitzungsindex|Anteile nach Chat|des Gesamtverbrauchs|Darstellung|Sprache|Design|Milchglas-Karten|Eigene Farben|Speichern|Gespeichert|Zurücksetzen",
    "Wie Codex|Abendlicht|Ozean|Wald|Benutzerdefiniert|Live-Vorschau|Schreibgeschützte Browservorschau|Oberflächen|Text|Akzente und Modelle|Chatdiagramm|Einen gültigen Chatlink oder eine ID eingeben|Keine lokalen Daten|Unbekannt",
    "Hintergrund|Karte|Chatliste|Steuerelement|Hover|Rand|Schatten|Haupttext|Sekundärtext|Verbrauchswerte|Link|Fokus|Verlaufsanfang|Verlaufsende|Akzent für heute|Akzent für Verlauf|Blaues Modell|Türkises Modell|Bernsteinfarbenes Modell|Violettes Modell|Rosa Modell|Graues Modell|Diagrammfarbe",
    "Verbrauchstrends|Letzte 7 Tage|Letzte 30 Tage|Alle Modelle|Summe im Zeitraum|Spitzentag|Tagesverbrauch|Datum auswählen|Chats an diesem Tag|Durchläufe an diesem Tag|Keine passenden Verbrauchsdaten für diesen Tag|Nicht zugeordneter Durchlauf|Hintergrundaufrufe",
    "Darstellung angewendet. Speichern fehlgeschlagen.|Erneut speichern",
  ],
  es: [
    "Uso de tokens|Uso de la conversación|Hoy|Uso acumulado|Conversaciones|Archivadas|Sin archivar|Todas|Actividad reciente|Mayor uso|Buscar conversaciones o modelos|Aún no hay datos de uso|No hay coincidencias|Actualizar|Cargando el uso…|No se pudo cargar el uso",
    "Entrada|Caché|Salida|Razonamiento|Total|Último turno|En curso|Finalizado|Historial de turnos|Anterior|Siguiente|Modelo desconocido|Conversación sin título",
    "Cambiar conversación|Ver|Conversación actual|Pegar un enlace o ID de conversación|Del índice de sesiones|Proporción por conversación|del uso acumulado|Apariencia|Idioma|Tema|Tarjetas esmeriladas|Colores personalizados|Guardar|Guardado|Restablecer",
    "Seguir a Codex|Ocaso|Océano|Bosque|Personalizado|Vista previa en vivo|Vista del navegador de solo lectura|Superficies|Texto|Acentos y modelos|Gráfico de conversaciones|Introduce un enlace o ID válido|No hay datos locales|Desconocido",
    "Fondo|Tarjeta|Lista de conversaciones|Control|Al pasar el cursor|Borde|Sombra|Texto principal|Texto secundario|Valores de uso|Enlace|Foco|Inicio del degradado|Fin del degradado|Acento de hoy|Acento del historial|Modelo azul|Modelo turquesa|Modelo ámbar|Modelo violeta|Modelo rosa|Modelo gris|Color del gráfico",
    "Tendencias de uso|Últimos 7 días|Últimos 30 días|Todos los modelos|Total del periodo|Día de mayor uso|Uso diario|Seleccionar fecha|Conversaciones del día|Turnos del día|No hay registros de uso correspondientes a ese día|Turno sin asignar|Llamadas en segundo plano",
    "Apariencia aplicada. No se pudo guardar.|Reintentar guardado",
  ],
  ko: [
    "토큰 사용량|대화 사용량|오늘 사용량|누적 사용량|대화 목록|보관됨|보관 안 됨|전체|최근 활동|사용량 많은 순|대화 또는 모델 검색|대화 사용량이 없습니다|일치하는 대화가 없습니다|새로고침|사용량을 불러오는 중…|사용량을 불러올 수 없습니다",
    "입력|캐시|출력|추론|합계|최근 턴|진행 중|종료됨|턴 기록|이전|다음|알 수 없는 모델|제목 없는 대화",
    "대화 전환|보기|현재 대화|대화 링크 또는 ID 붙여넣기|세션 색인에서 가져옴|대화별 비중|누적 사용량 대비|모양|표시 언어|테마|반투명 카드|사용자 지정 색상|저장|저장됨|초기화",
    "Codex 따르기|황혼|바다|숲|사용자 지정|실시간 미리보기|읽기 전용 브라우저 미리보기|화면 요소|텍스트|강조색 및 모델|대화 차트|유효한 대화 링크 또는 ID를 입력하세요|로컬 사용량이 없습니다|알 수 없음",
    "배경|카드|대화 목록|컨트롤|가리키기|테두리|그림자|기본 텍스트|보조 텍스트|사용량 수치|링크|포커스|그라데이션 시작|그라데이션 끝|오늘 강조색|기록 강조색|파란색 모델|청록색 모델|황갈색 모델|보라색 모델|분홍색 모델|회색 모델|차트 색상",
    "사용량 추이|최근 7일|최근 30일|모든 모델|기간 합계|사용량이 가장 많은 날|일별 사용량|날짜 선택|해당 날짜의 대화|해당 날짜의 턴|해당 날짜에 일치하는 사용 기록이 없습니다|연결되지 않은 턴|백그라운드 호출",
    "모양을 적용했지만 저장하지 못했습니다|다시 저장",
  ],
};

export const messages = Object.fromEntries(Object.entries(rows).map(([language, lines]) => {
  const values = lines.join("|").split("|");
  if (values.length !== keys.length) throw new Error("Missing translations for " + language);
  return [language, Object.fromEntries(keys.map((key, index) => [key, values[index]]))];
}));
