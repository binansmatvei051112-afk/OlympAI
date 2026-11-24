import {
  BrandLogo,
  IconActivity,
  IconAlert,
  IconArrowRight,
  IconChart,
  IconLayers,
  IconMentor,
  IconSandbox,
  IconShieldCheck,
  IconTelegram,
  IconTerminal,
} from './Icons';

const METRICS = [
  {
    value: '3 500+',
    label: 'Задач с Codeforces',
    icon: IconLayers,
  },
  {
    value: 'C++20 / Py3',
    label: 'Компиляция и тесты',
    icon: IconTerminal,
  },
  {
    value: 'cgroups v2',
    label: 'Песочница isolate',
    icon: IconSandbox,
  },
  {
    value: '0 спойлеров',
    label: 'Подсказки без кода',
    icon: IconShieldCheck,
  },
];

const FEATURES = [
  {
    icon: IconMentor,
    accent: 'blue',
    title: 'ИИ-наставник вместо готового ответа',
    description:
      'Анализирует твой код, условие задачи и вердикт судьи. Помогает найти ошибку наводящими вопросами и не выдает готовое решение.',
  },
  {
    icon: IconSandbox,
    accent: 'green',
    title: 'Честная проверка в песочнице isolate',
    description:
      'Код компилируется и запускается в изолированной среде Linux с раздельным контролем CPU-времени, памяти OOM и защитой от инъекций.',
  },
  {
    icon: IconActivity,
    accent: 'blue',
    title: 'Единый аккаунт: Сайт + Telegram',
    description:
      'Входи по одноразовому коду из бота или по паролю без Telegram. Прогресс, решенные задачи и ежедневный стрик синхронизированы.',
  },
];

const STEPS = [
  {
    number: '01',
    title: 'Выбираешь задачу',
    description:
      'Фильтруешь каталог по рейтингу и алгоритмической теме или берешь случайную задачу на тренировку.',
  },
  {
    number: '02',
    title: 'Отправляешь решение',
    description:
      'Пишешь код на C++20 или Python 3 — очередь воркеров проверяет его в isolate и возвращает точный вердикт.',
  },
  {
    number: '03',
    title: 'Разбираешь ошибку с ИИ',
    description:
      'При WA, TLE, RE или CE запрашиваешь разбор. Наставник указывает, какое ограничение или случай ты упустил.',
  },
];

export function Landing({ user, onAuthClick, onStartClick, onProgressClick }) {
  return (
    <main id="top" className="landing">
      {/* ===== HERO ===== */}
      <section className="hero-section">
        <div className="container hero-grid">
          <div className="hero-copy">
            <div className="status-pill">
              <span className="status-dot" aria-hidden="true" />
              <span>Платформа для олимпиадников 12–17 лет</span>
            </div>

            <h1 className="hero-title">
              Олимпиадное программирование с{' '}
              <span className="text-gradient">персональным ИИ-наставником</span>
            </h1>

            <p className="hero-subtitle">
              Решай задачи уровня Codeforces, проверяй решения в настоящей песочнице{' '}
              <code>isolate</code> и понимай, почему падает код — без репетитора и без готовых
              спойлеров.
            </p>

            <div className="hero-actions">
              <button type="button" className="btn btn-primary btn-lg" onClick={onStartClick}>
                <span>{user ? 'Продолжить решать' : 'Начать решать'}</span>
                <IconArrowRight size={17} />
              </button>
              {user ? (
                <button
                  type="button"
                  className="btn btn-secondary btn-lg"
                  onClick={onProgressClick}
                >
                  <IconChart size={17} />
                  <span>Мой прогресс</span>
                </button>
              ) : (
                <button type="button" className="btn btn-secondary btn-lg" onClick={onAuthClick}>
                  <IconTelegram size={17} />
                  <span>Войти в аккаунт</span>
                </button>
              )}
            </div>

            {!user && (
              <p className="hero-footnote">
                Поддержка входа через Telegram-бота и отдельной регистрации на сайте.
              </p>
            )}
          </div>

          {/* ===== IDE & MENTOR PREVIEW ===== */}
          <div className="preview-card" aria-label="Пример разбора ошибки в OlympAI">
            <div className="preview-topbar">
              <div className="window-dots" aria-hidden="true">
                <span />
                <span />
                <span />
              </div>
              <span className="preview-filename">problem_158A / solution.cpp</span>
              <span className="lang-badge">C++20</span>
            </div>

            <pre className="preview-code">
              <code>
                <span className="code-line">
                  <span className="ln">01</span>
                  <span className="kw">#include</span> &lt;iostream&gt;
                </span>
                <span className="code-line">
                  <span className="ln">02</span>
                  <span className="kw">int</span> main() {'{'}
                </span>
                <span className="code-line code-line-warn">
                  <span className="ln">03</span>
                  {'  '}
                  <span className="kw">int</span> n, sum = 0;
                </span>
                <span className="code-line">
                  <span className="ln">04</span>
                  {'  '}std::cin &gt;&gt; n;
                </span>
                <span className="code-line">
                  <span className="ln">05</span>
                  {'  '}
                  <span className="kw">for</span> (<span className="kw">int</span> i = 0; i &lt; n;
                  ++i) sum += i;
                </span>
                <span className="code-line">
                  <span className="ln">06</span>
                  {'  '}std::cout &lt;&lt; sum;
                </span>
                <span className="code-line">
                  <span className="ln">07</span>
                  {'}'}
                </span>
              </code>
            </pre>

            <div className="preview-verdict">
              <div className="verdict-pill verdict-wa">
                <IconAlert size={14} />
                <span>WA · тест #4</span>
              </div>
              <div className="verdict-meta">
                <span>18 мс CPU</span>
                <span className="meta-sep">/</span>
                <span>3 540 КБ</span>
              </div>
            </div>

            <div className="preview-mentor">
              <div className="mentor-header">
                <span className="mentor-icon">
                  <IconMentor size={15} />
                </span>
                <span className="mentor-label">ИИ-наставник</span>
              </div>
              <p className="mentor-text">
                Посмотри на ограничения входных данных: в задаче сумма может достигать{' '}
                <code>10^14</code>. Какое максимальное число помещается в тип <code>int</code> в
                строке 3?
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ===== METRICS STRIP ===== */}
      <section id="architecture" className="metrics-section">
        <div className="container metrics-grid">
          {METRICS.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.value} className="metric-item">
                <div className="metric-icon">
                  <Icon size={18} />
                </div>
                <div>
                  <div className="metric-value">{item.value}</div>
                  <div className="metric-label">{item.label}</div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* ===== FEATURES ===== */}
      <section id="features" className="section">
        <div className="container">
          <div className="section-head">
            <span className="section-kicker">Возможности</span>
            <h2>Сделано специально для самостоятельной подготовки</h2>
          </div>

          <div className="features-grid">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <article key={feature.title} className="feature-card">
                  <div className={`feature-icon feature-icon-${feature.accent}`}>
                    <Icon size={20} />
                  </div>
                  <h3>{feature.title}</h3>
                  <p>{feature.description}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* ===== HOW IT WORKS ===== */}
      <section id="workflow" className="section">
        <div className="container">
          <div className="section-head">
            <span className="section-kicker">Процесс</span>
            <h2>Три шага от ошибки до понимания</h2>
          </div>

          <div className="steps-grid">
            {STEPS.map((step) => (
              <div key={step.number} className="step-card">
                <span className="step-number">{step.number}</span>
                <h3>{step.title}</h3>
                <p>{step.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ===== CTA BANNER ===== */}
      <section className="section cta-section">
        <div className="container">
          <div className="cta-box">
            <div>
              <h2>Готов проверить первое решение?</h2>
              <p>
                Открой каталог из 3 500 задач или подключи Telegram-бота для ежедневных напоминаний
                о стрике.
              </p>
            </div>
            <div className="cta-actions">
              <button type="button" className="btn btn-primary btn-lg" onClick={onStartClick}>
                <span>Открыть задачи</span>
                <IconArrowRight size={16} />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ===== FOOTER ===== */}
      <footer className="footer">
        <div className="container footer-inner">
          <div className="footer-brand">
            <BrandLogo size={26} />
            <span>OlympAI — проект для школьников и олимпиадников</span>
          </div>
          <div className="footer-links">
            <a
              href={`https://t.me/${(import.meta.env.VITE_TELEGRAM_BOT_USERNAME || 'OlympAI_tutor_bot').replace(/^@/, '')}`}
              target="_blank"
              rel="noopener noreferrer"
            >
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
            <span className="footer-dot" aria-hidden="true" />
            <span>2026</span>
          </div>
        </div>
      </footer>
    </main>
  );
}
