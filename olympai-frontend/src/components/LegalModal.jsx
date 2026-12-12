import { useEffect, useRef } from 'react';
import { IconClose } from './Icons';

export function LegalModal({ doc, onClose }) {
  const closeBtnRef = useRef(null);

  useEffect(() => {
    const prevActive = document.activeElement;
    closeBtnRef.current?.focus();

    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (prevActive && typeof prevActive.focus === 'function') {
        prevActive.focus();
      }
    };
  }, [onClose]);

  const isTerms = doc === 'terms';

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card modal-card-wide">
        <div className="modal-header">
          <h2 id="legal-modal-title" className="legal-modal-title">
            {isTerms ? 'Пользовательское соглашение' : 'Политика обработки данных'}
          </h2>
          <button
            ref={closeBtnRef}
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Закрыть окно"
          >
            <IconClose size={18} />
          </button>
        </div>

        <div className="legal-body">
          {isTerms ? (
            <>
              <p>
                OlympAI является некоммерческой учебной платформой для самостоятельной подготовки
                школьников к олимпиадам по информатике и спортивному программированию.
              </p>
              <p>
                Отправляемый исходный код исполняется исключительно в изолированной Linux-песочнице
                <code>isolate</code> с ограничениями по времени, памяти и диску. Попытки обхода
                песочницы, намеренной перегрузки сервиса или автоматического спама запрещены.
              </p>
              <p>
                Условия задач взяты из открытых материалов Codeforces; расширенные наборы тестов
                используются на основе открытого датасета <code>open-r1/codeforces</code> по
                лицензии CC-BY-4.0.
              </p>
            </>
          ) : (
            <>
              <p>
                Платформа хранит только минимальный набор данных, необходимый для работы аккаунта:
                никнейм, хеш пароля (алгоритм <code>scrypt</code>), идентификатор Telegram при
                добровольной привязке, историю посылок и статистику решений.
              </p>
              <p>
                Пароли не хранятся в открытом виде. Данные не передаются третьим лицам в рекламных
                или коммерческих целях. При запросе подсказки текст решения отправляется в модель
                ИИ-наставника после очистки от потенциальных промпт-инъекций.
              </p>
              <p>
                Черновики кода сохраняются локально в браузере (<code>localStorage</code>) и могут
                быть очищены пользователем в любой момент.
              </p>
            </>
          )}
        </div>

        <div className="modal-footer">
          <span className="legal-updated">Редакция: декабрь 2026</span>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
            Понятно
          </button>
        </div>
      </div>
    </div>
  );
}
