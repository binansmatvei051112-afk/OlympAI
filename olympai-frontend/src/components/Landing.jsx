import { useState } from 'react';
import { BrandLogo, IconAlert, IconCheckCircle } from './Icons';

const NUMERIC_METRICS = [
  { value: '3 500', label: 'Задач в базе с условиями RU и EN' },
  { value: '31 701', label: 'Скрытый тест из open-r1/codeforces' },
  { value: '0', label: 'Строк готового кода от ИИ-наставника' },
];

const RUNTIME_SPECS = [
  { key: 'Песочница', value: 'isolate · Linux cgroups v2' },
  { key: 'Компиляторы', value: 'g++ (C++20) · Python 3' },
  { key: 'Режимы', value: 'Практика · Custom Run · Бот' },
];

const PREVIEW_TABS = [
  { id: 'wa', label: '01. Посылка WA' },
  { id: 'hint', label: '02. Подсказка ИИ', featured: true },
  { id: 'ok', label: '03. После правки' },
];

export function Landing({ user, onAuthClick, onStartClick, onProgressClick, onOpenLegal }) {
  const [previewTab, setPreviewTab] = useState('wa');
  const tgBot = (import.meta.env.VITE_TELEGRAM_BOT_USERNAME || 'OlympAI_tutor_bot').replace(/^@/, '');

  return (
    <main id="top" className="landing">
      {/* ===== ASYMMETRIC HERO ===== */}
      <section className="hero-section">
        <div className="container hero-grid">
          <div className="hero-copy">
            <h1 className="hero-title">
              Олимпиадные задачи с песочницей isolate.{' '}
              <span className="hero-title-muted">Разбор ошибок без готового кода.</span>
            </h1>

            <p className="hero-subtitle">
              Решай задачи уровня Codeforces на 20+ скрытых тестах и разбирай причины{' '}
              <span className="vbadge vbadge-wa">WA</span>{' '}
              <span className="vbadge vbadge-tle">TLE</span>{' '}
              <span className="vbadge vbadge-ce">CE</span> до вердикта{' '}
              <span className="vbadge vbadge-ac">OK</span> вместе с ИИ-наставником.
            </p>

            <div className="hero-actions">
              <button type="button" className="btn btn-primary btn-lg" onClick={onStartClick}>
                {user ? 'Открыть каталог задач' : 'Перейти к задачам'}
              </button>
              {user ? (
                <button
                  type="button"
                  className="btn btn-secondary btn-lg"
                  onClick={onProgressClick}
                >
                  Мой прогресс
                </button>
              ) : (
                <button type="button" className="btn btn-secondary btn-lg" onClick={onAuthClick}>
                  Войти или создать аккаунт
                </button>
              )}
            </div>

            {!user && (
              <p className="hero-footnote">
                Вход по паролю на сайте или через Telegram-бота{' '}
                <a
                  href={`https://t.me/${tgBot}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hero-footnote-link"
                >
                  @{tgBot}
                </a>
                .
              </p>
            )}
          </div>

          {/* ===== INTERACTIVE IDE PREVIEW (PRIMARY VISUAL ANCHOR) ===== */}
          <div className="preview-panel" aria-label="Интерактивный пример разбора задачи 4A">
            <div className="preview-header">
              <div className="preview-meta-left">
                <span className="preview-id tabular">4A</span>
                <span className="preview-title">Арбуз · solution.cpp</span>
              </div>
              <div className="preview-meta-right">
                <span className="preview-lang tabular">C++20</span>
                <span className="preview-lang tabular">isolate</span>
              </div>
            </div>

            <div className="preview-tabs" role="tablist" aria-label="Этапы разбора посылки">
              {PREVIEW_TABS.map((t) => {
                const isActive = previewTab === t.id;
                const isHintCue = t.featured && previewTab === 'wa';
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    className={`preview-tab-btn ${isActive ? 'preview-tab-active' : ''} ${
                      isHintCue ? 'preview-tab-cue' : ''
                    }`}
                    onClick={() => setPreviewTab(t.id)}
                  >
                    {t.featured && (
                      <span
                        className={`preview-tab-dot ${isActive ? 'preview-tab-dot-active' : ''}`}
                        aria-hidden="true"
                      />
                    )}
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            <pre className="preview-code">
              <code>
                <span className="code-line">
                  <span className="ln">01</span>
                  <span className="syn-pre">#include</span>{' '}
                  <span className="syn-str">&lt;iostream&gt;</span>
                </span>
                <span className="code-line">
                  <span className="ln">02</span>
                  <span className="syn-kw">using namespace</span>{' '}
                  <span className="syn-type">std</span>;
                </span>
                <span className="code-line">
                  <span className="ln">03</span>
                  <span className="syn-type">int</span> <span className="syn-fn">main</span>() {'{'}
                </span>
                <span className="code-line">
                  <span className="ln">04</span>
                  {'  '}
                  <span className="syn-type">int</span> w; <span className="syn-id">cin</span>{' '}
                  <span className="syn-op">&gt;&gt;</span> w;
                </span>
                <span
                  className={`code-line ${
                    previewTab === 'ok' ? 'code-line-ok' : 'code-line-warn'
                  }`}
                >
                  <span className="ln">05</span>
                  {'  '}
                  {previewTab === 'ok' ? (
                    <>
                      <span className="syn-kw">if</span> (w <span className="syn-op">%</span>{' '}
                      <span className="syn-num">2</span> <span className="syn-op">==</span>{' '}
                      <span className="syn-num">0</span> <span className="syn-op">&amp;&amp;</span>{' '}
                      w <span className="syn-op">&gt;</span> <span className="syn-num">2</span>){' '}
                      <span className="syn-id">cout</span> <span className="syn-op">&lt;&lt;</span>{' '}
                      <span className="syn-str">&quot;YES&quot;</span>;
                    </>
                  ) : (
                    <>
                      <span className="syn-kw">if</span> (w <span className="syn-op">%</span>{' '}
                      <span className="syn-num">2</span> <span className="syn-op">==</span>{' '}
                      <span className="syn-num">0</span>) <span className="syn-id">cout</span>{' '}
                      <span className="syn-op">&lt;&lt;</span>{' '}
                      <span className="syn-str">&quot;YES&quot;</span>;
                    </>
                  )}
                </span>
                <span className="code-line">
                  <span className="ln">06</span>
                  {'  '}
                  <span className="syn-kw">else</span> <span className="syn-id">cout</span>{' '}
                  <span className="syn-op">&lt;&lt;</span>{' '}
                  <span className="syn-str">&quot;NO&quot;</span>;
                </span>
                <span className="code-line">
                  <span className="ln">07</span>
                  {'}'}
                </span>
              </code>
            </pre>

            {previewTab === 'ok' ? (
              <div className="preview-verdict">
                <div className="verdict-tag verdict-tag-ok">
                  <IconCheckCircle size={14} />
                  <span className="vbadge vbadge-ac">OK</span>
                  <span>20 / 20 тестов</span>
                </div>
                <div className="verdict-meta tabular">
                  <span>1 мс</span>
                  <span className="meta-sep">/</span>
                  <span>3 520 КБ</span>
                </div>
              </div>
            ) : (
              <div className="preview-verdict">
                <div className="verdict-tag verdict-tag-fail">
                  <IconAlert size={14} />
                  <span className="vbadge vbadge-wa">WA</span>
                  <span>тест #1</span>
                </div>
                <div className="verdict-meta tabular">
                  <span>1 мс</span>
                  <span className="meta-sep">/</span>
                  <span>3 520 КБ</span>
                </div>
              </div>
            )}

            <div className="preview-mentor">
              {previewTab === 'wa' && (
                <div className="preview-mentor-action-row">
                  <p className="mentor-text">
                    Тест <code>#1</code> не пройден · неверный ответ на граничном значении.
                  </p>
                  <button
                    type="button"
                    className="preview-step-btn"
                    onClick={() => setPreviewTab('hint')}
                  >
                    Разобрать с ИИ
                  </button>
                </div>
              )}
              {previewTab === 'hint' && (
                <>
                  <div className="mentor-header">
                    <span className="mentor-label">ИИ-наставник</span>
                    <span className="mentor-quota tabular">1 / 20 за сутки</span>
                  </div>
                  <p className="mentor-text">
                    В строке 5 проверяется только чётность <code>w % 2 == 0</code>. Подумай о
                    минимальном чётном весе <code>w = 2</code>: на какие две части положительного
                    веса его можно разделить и будут ли обе чётными?
                  </p>
                </>
              )}
              {previewTab === 'ok' && (
                <p className="mentor-text">
                  Все 20 тестов пройдены за <code>1 мс</code> · задача засчитана в прогресс и серию
                  дней.
                </p>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ===== ASYMMETRIC TELEMETRY & RUNTIME STRIP ===== */}
      <section className="metrics-strip" aria-label="Параметры платформы">
        <div className="container metrics-layout">
          <div className="metrics-numbers">
            {NUMERIC_METRICS.map((item) => (
              <div key={item.label} className="metric-num-cell">
                <div className="metric-num-value tabular">{item.value}</div>
                <div className="metric-num-label">{item.label}</div>
              </div>
            ))}
          </div>

          <dl className="metrics-runtime">
            {RUNTIME_SPECS.map((spec) => (
              <div key={spec.key} className="runtime-row">
                <dt className="runtime-key">{spec.key}</dt>
                <dd className="runtime-val tabular">{spec.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* ===== COMPACT ENGINEERING SPEC TABLE ===== */}
      <section className="section">
        <div className="container">
          <div className="section-head">
            <h2>Как устроен OlympAI</h2>
          </div>

          <div className="arch-table">
            <article className="arch-row">
              <div className="arch-head">
                <h3>Песочница isolate</h3>
                <span className="arch-tag tabular">sandbox</span>
              </div>
              <p className="arch-desc">
                Компиляция и запуск в изолированном окружении Linux с отдельным замером CPU-времени,
                контролем OOM-памяти и защитой от чтения файлов хоста.
              </p>
              <div className="arch-detail">
                <div className="arch-detail-badges">
                  <span className="vbadge vbadge-ac">OK</span>
                  <span className="vbadge vbadge-wa">WA</span>
                  <span className="vbadge vbadge-tle">TLE</span>
                  <span className="vbadge vbadge-ce">CE</span>
                </div>
                <span className="arch-detail-meta tabular">cgroups v2 · OOM guard</span>
              </div>
            </article>

            <article className="arch-row">
              <div className="arch-head">
                <h3>ИИ-наставник без спойлеров</h3>
                <span className="arch-tag tabular">mentor-guard</span>
              </div>
              <p className="arch-desc">
                Наставник видит условие, код, номер упавшего теста и лог компилятора. Входной фильтр
                режет промпт-инъекции, а серверный валидатор блокирует утечки готового кода.
              </p>
              <div className="arch-detail">
                <div className="arch-pipeline tabular">
                  <span>PromptGuard</span>
                  <span className="arch-arrow">/</span>
                  <span>Validator</span>
                </div>
                <span className="arch-detail-meta tabular">20 подсказок / сутки</span>
              </div>
            </article>

            <article className="arch-row">
              <div className="arch-head">
                <h3>Custom Run и черновики</h3>
                <span className="arch-tag tabular">workspace</span>
              </div>
              <p className="arch-desc">
                Перед отправкой на скрытые тесты можно прогнать решение на собственных входных
                данных с выводом stdout и stderr. Код автоматически сохраняется в браузере.
              </p>
              <div className="arch-detail">
                <div className="arch-pipeline tabular">
                  <span>stdin</span>
                  <span className="arch-arrow">/</span>
                  <span>stdout · stderr</span>
                </div>
                <span className="arch-detail-meta tabular">autosave · localStorage</span>
              </div>
            </article>

            <article className="arch-row">
              <div className="arch-head">
                <h3>Единый аккаунт и Telegram-бот</h3>
                <span className="arch-tag tabular">sync</span>
              </div>
              <p className="arch-desc">
                Вход по паролю или одноразовому коду из бота. Прогресс, серия дней, слабые темы и
                вечерние напоминания синхронизированы в одной базе PostgreSQL.
              </p>
              <div className="arch-detail">
                <div className="arch-pipeline tabular">
                  <span>Web JWT</span>
                  <span className="arch-arrow">/</span>
                  <span>@{tgBot}</span>
                </div>
                <span className="arch-detail-meta tabular">напоминания в 20:00</span>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* ===== COMPACT CTA ===== */}
      <section className="section cta-section">
        <div className="container">
          <div className="cta-box">
            <div>
              <h2>Начни с первой задачи в каталоге</h2>
              <p>
                2 587 чистых задач с фильтрами по рейтингу и темам. Регистрация не нужна, чтобы
                читать условия.
              </p>
            </div>
            <div className="cta-actions">
              <button type="button" className="btn btn-primary btn-lg" onClick={onStartClick}>
                Открыть каталог
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ===== FOOTER WITH LEGAL & ATTRIBUTION ===== */}
      <footer className="footer">
        <div className="container footer-inner">
          <div className="footer-left">
            <div className="footer-brand">
              <BrandLogo size={22} />
              <span>OlympAI · 2026</span>
            </div>
            <span className="footer-attr">Тесты: open-r1/codeforces (CC-BY-4.0)</span>
          </div>

          <div className="footer-links">
            <button
              type="button"
              className="legal-link-btn"
              onClick={() => onOpenLegal?.('terms')}
            >
              Соглашение
            </button>
            <span className="footer-dot" aria-hidden="true" />
            <button
              type="button"
              className="legal-link-btn"
              onClick={() => onOpenLegal?.('privacy')}
            >
              Политика данных
            </button>
            <span className="footer-dot" aria-hidden="true" />
            <a href={`https://t.me/${tgBot}`} target="_blank" rel="noopener noreferrer">
              Telegram-бот
            </a>
            <span className="footer-dot" aria-hidden="true" />
            <a
              href="https://gitlab.com/olympai-group/olympai"
              target="_blank"
              rel="noreferrer"
            >
              GitLab
            </a>
          </div>
        </div>
      </footer>
    </main>
  );
}
