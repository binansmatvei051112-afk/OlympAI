import { useState } from 'react';
import './App.css'; // Импортируем стили

function App() {
  // --- СОСТОЯНИЕ (STATE) ---
  // В React состояние заменяет ручной поиск элементов через document.getElementById.
  // Здесь мы храним то, что пользователь вводит в поле кода, выбранный язык и статус отправки.
  const [code, setCode] = useState('');
  const [language, setLanguage] = useState('cpp');
  const [verdict, setVerdict] = useState(null);
  const [isLoading, setIsLoading] = useState(false);

  // --- ОБРАБОТЧИК КЛИКА (Отправка кода) ---
  // В будущем здесь будет реальный запрос (fetch) к твоему FastAPI-бэкенду на /submit
  const handleSubmit = (e) => {
    e.preventDefault(); // Предотвращаем перезагрузку страницы по умолчанию

    if (!code.trim()) {
      alert('Пожалуйста, введите код решения!');
      return;
    }

    setIsLoading(true);
    setVerdict(null);

    // Имитируем сетевой запрос к бэкенду (таймаут 1.5 секунды)
    setTimeout(() => {
      setIsLoading(false);
      // Имитируем ответ от твоего судейского ядра (Isolate)
      setVerdict({
        status: 'OK',
        time: '0.018s',
        memory: '496 KB',
        message: 'Все тесты пройдены успешно! ИИ-наставник одобряет.'
      });
    }, 1500);
  };

  return (
    <div className="landing-container">
      {/* ===== ШАПКА САЙТА ===== */}
      <header className="header">
        <div className="logo">
          <span className="logo-icon">⚡</span>
          <h1>OlympAI</h1>
        </div>
        <p className="subtitle">Твой персональный ИИ-наставник по олимпиадному программированию</p>
      </header>

      {/* ===== ОСНОВНОЙ КОНТЕНТ ===== */}
      <main className="main-content">
        
        {/* Блок с фичами (статичные карточки) */}
        <section className="features-grid">
          <div className="feature-card">
            <h3>🤖 Умный ИИ-анализ</h3>
            <p>Не дает готовых решений, а указывает на ошибку (WA, TLE, RE) и задает наводящие вопросы.</p>
          </div>
          <div className="feature-card">
            <h3>🛡️ Безопасная песочница</h3>
            <p>Твой код компилируется и проверяется в изолированной среде Linux через cgroups v2.</p>
          </div>
          <div className="feature-card">
            <h3>🔥 Система стриков</h3>
            <p>Решай задачи каждый день, поддерживай серию побед и отслеживай свой прогресс.</p>
          </div>
        </section>

        {/* Интерактивная секция: Песочница / Отправка решения */}
        <section className="sandbox-section">
          <h2>Попробуй отправить решение</h2>
          
          <form onSubmit={handleSubmit} className="code-form">
            
            {/* Выбор языка программирования */}
            <div className="form-control">
              <label htmlFor="lang-select">Язык:</label>
              <select 
                id="lang-select" 
                value={language} 
                onChange={(e) => setLanguage(e.target.value)}
              >
                <option value="cpp">C++ (GCC)</option>
                <option value="python">Python 3</option>
              </select>
            </div>

            {/* Текстовое поле для ввода кода */}
            <div className="form-control">
              <label htmlFor="code-area">Вставь свой код:</label>
              <textarea 
                id="code-area"
                rows="8"
                placeholder="// Напиши код здесь..."
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </div>

            {/* Кнопка отправки. Меняет текст, если идет загрузка */}
            <button type="submit" className="submit-btn" disabled={isLoading}>
              {isLoading ? 'Компиляция и тесты...' : 'Отправить на проверку 🚀'}
            </button>
          </form>

          {/* Блок вывода результата (рендерится условно, только если verdict не null) */}
          {verdict && (
            <div className="verdict-box">
              <h3>Вердикт судьи: <span className="ok">{verdict.status}</span></h3>
              <p>⏱ Время: {verdict.time} | 📦 Память: {verdict.memory}</p>
              <p className="verdict-msg">{verdict.message}</p>
            </div>
          )}
        </section>

      </main>

      {/* ===== ФУТЕР ===== */}
      <footer className="footer">
        <p>© 2026 OlympAI Project. Разрабатывается для региональных олимпиадников.</p>
      </footer>
    </div>
  );
}

export default App; // Экспортируем главный компонент