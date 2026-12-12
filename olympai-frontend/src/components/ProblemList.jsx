import { useEffect, useState } from 'react';
import { getProblems, getRandomProblem } from '../api';
import {
  IconAlert,
  IconArrowRight,
  IconCheckCircle,
  IconChevronLeft,
  IconChevronRight,
  IconClose,
  IconFilter,
  IconRefresh,
  IconShuffle,
} from './Icons';

const PER_PAGE = 20;

const RATING_PRESETS = [
  { id: 'all', label: 'Все', min: '', max: '' },
  { id: 'starter', label: '800–1000', min: '800', max: '1000' },
  { id: 'base', label: '1100–1400', min: '1100', max: '1400' },
  { id: 'mid', label: '1500–1900', min: '1500', max: '1900' },
  { id: 'hard', label: '2000+', min: '2000', max: '' },
];

const POPULAR_TAGS = [
  'реализация',
  'математика',
  'жадные алгоритмы',
  'бинарный поиск',
  'динамическое программирование',
  'графы',
  'сортировки',
  'строки',
  'структуры данных',
  'теория чисел',
];

const ALL_TAGS = [
  'реализация',
  'математика',
  'жадные алгоритмы',
  'перебор',
  'бинарный поиск',
  'динамическое программирование',
  'графы',
  'сортировки',
  'строки',
  'структуры данных',
  'DFS и подобные',
  'конструктивные алгоритмы',
  'теория чисел',
  'комбинаторика',
  'кратчайшие пути',
  'деревья',
  'два указателя',
  'битовые маски',
  'игры',
  'матрицы',
  'теория вероятностей',
  'потоки',
  'быстрое преобразование Фурье',
  'интерактивные задачи',
  'meet-in-the-middle',
  'тернарный поиск',
  'парсинг выражений',
  'хеширование',
  'разделяй и властвуй',
  'СНМ (система непересекающихся множеств)',
  'расписания',
  'суффиксные структуры',
  'китайская теорема об остатках',
  '2-SAT',
  'паросочетания',
  'геометрия',
];

function getRatingTier(rating) {
  if (!rating) return 'rating-none';
  if (rating <= 1199) return 'rating-newbie';
  if (rating <= 1399) return 'rating-pupil';
  if (rating <= 1599) return 'rating-specialist';
  if (rating <= 1899) return 'rating-expert';
  if (rating <= 2099) return 'rating-cm';
  return 'rating-master';
}

const STATUS_OPTIONS = [
  { id: 'all', label: 'Все' },
  { id: 'unsolved', label: 'Нерешённые' },
  { id: 'solved', label: 'Решённые' },
];

export function ProblemList({ user, initialTag = '', solvedSet, onSelectProblem }) {
  const [draftSearch, setDraftSearch] = useState('');
  const [draftMin, setDraftMin] = useState('');
  const [draftMax, setDraftMax] = useState('');
  const [draftTag, setDraftTag] = useState(initialTag);
  const [validationError, setValidationError] = useState('');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(Boolean(initialTag));

  const [query, setQuery] = useState({
    page: 1,
    search: '',
    ratingMin: '',
    ratingMax: '',
    tag: initialTag,
    solveStatus: 'all',
    nonce: 0,
  });

  const requestKey = `${query.page}|${query.search}|${query.ratingMin}|${query.ratingMax}|${query.tag}|${query.solveStatus}|${query.nonce}`;

  const [fetchState, setFetchState] = useState({
    key: '',
    problems: [],
    total: 0,
    error: '',
  });

  const [randomLoading, setRandomLoading] = useState(false);
  const [randomError, setRandomError] = useState('');

  const isLoading = fetchState.key !== requestKey;

  useEffect(() => {
    let cancelled = false;

    getProblems({
      page: query.page,
      perPage: PER_PAGE,
      search: query.search,
      ratingMin: query.ratingMin,
      ratingMax: query.ratingMax,
      tag: query.tag,
      solveStatus: user ? query.solveStatus : 'all',
    })
      .then((data) => {
        if (!cancelled) {
          setFetchState({
            key: requestKey,
            problems: data.problems || [],
            total: data.total || 0,
            error: '',
          });
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setFetchState({
            key: requestKey,
            problems: [],
            total: 0,
            error: err.message || 'Не удалось загрузить каталог задач.',
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [query.page, query.search, query.ratingMin, query.ratingMax, query.tag, query.solveStatus, user, requestKey]);

  const totalPages = Math.max(1, Math.ceil(fetchState.total / PER_PAGE));
  const activeFiltersCount =
    (query.search ? 1 : 0) +
    (query.ratingMin || query.ratingMax ? 1 : 0) +
    (query.tag ? 1 : 0) +
    (query.solveStatus !== 'all' ? 1 : 0);
  const hasActiveFilters = activeFiltersCount > 0;

  const applyFilters = (
    nextMin,
    nextMax,
    nextTag,
    nextSearch = draftSearch,
    nextStatus = query.solveStatus,
  ) => {
    setValidationError('');
    setRandomError('');

    const minStr = String(nextMin).trim();
    const maxStr = String(nextMax).trim();
    const searchStr = String(nextSearch).trim();

    if (minStr && maxStr && Number(minStr) > Number(maxStr)) {
      setValidationError('Минимальный рейтинг не может быть больше максимального.');
      return;
    }

    setQuery((prev) => ({
      page: 1,
      search: searchStr,
      ratingMin: minStr,
      ratingMax: maxStr,
      tag: nextTag,
      solveStatus: nextStatus,
      nonce: prev.nonce + 1,
    }));
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    applyFilters(draftMin, draftMax, draftTag, draftSearch, query.solveStatus);
  };

  const handlePresetClick = (preset) => {
    setDraftMin(preset.min);
    setDraftMax(preset.max);
    applyFilters(preset.min, preset.max, draftTag, draftSearch, query.solveStatus);
  };

  const handleTagToggle = (tagValue) => {
    const nextTag = query.tag === tagValue ? '' : tagValue;
    setDraftTag(nextTag);
    applyFilters(draftMin, draftMax, nextTag, draftSearch, query.solveStatus);
  };

  const handleStatusChange = (nextStatus) => {
    applyFilters(draftMin, draftMax, draftTag, draftSearch, nextStatus);
  };

  const handleReset = () => {
    setDraftSearch('');
    setDraftMin('');
    setDraftMax('');
    setDraftTag('');
    setValidationError('');
    setRandomError('');
    setQuery((prev) => ({
      page: 1,
      search: '',
      ratingMin: '',
      ratingMax: '',
      tag: '',
      solveStatus: 'all',
      nonce: prev.nonce + 1,
    }));
  };

  const handlePageChange = (nextPage) => {
    if (nextPage < 1 || nextPage > totalPages || nextPage === query.page) return;
    setQuery((prev) => ({ ...prev, page: nextPage }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleRandomClick = async () => {
    setRandomError('');
    setRandomLoading(true);
    try {
      const problem = await getRandomProblem({
        ratingMin: query.ratingMin,
        ratingMax: query.ratingMax,
        tag: query.tag,
      });
      onSelectProblem(problem);
    } catch (err) {
      setRandomError(err.message || 'Не удалось подобрать случайную задачу.');
    } finally {
      setRandomLoading(false);
    }
  };

  const handleRetry = () => {
    setQuery((prev) => ({ ...prev, nonce: prev.nonce + 1 }));
  };

  return (
    <main className="catalog-page">
      <div className="container">
        {/* ===== HEADER ===== */}
        <div className="catalog-header">
          <div>
            <div className="catalog-title-row">
              <h1>Каталог задач</h1>
              {!isLoading && !fetchState.error && (
                <span className="catalog-count-pill">
                  {fetchState.total.toLocaleString('ru-RU')} задач
                </span>
              )}
            </div>
            <p className="catalog-subtitle">
              Выбирай задачу по сложности и теме или запускай случайную тренировку.
            </p>
          </div>

          <button
            type="button"
            className="btn btn-primary btn-lg"
            onClick={handleRandomClick}
            disabled={randomLoading}
          >
            <IconShuffle size={16} />
            <span>{randomLoading ? 'Подбираем...' : 'Случайная задача'}</span>
          </button>
        </div>

        {/* ===== FILTERS PANEL ===== */}
        <section className="filter-panel" aria-label="Фильтры каталога">
          <div className="mobile-filter-toggle-row">
            <button
              type="button"
              className="mobile-filter-toggle"
              aria-expanded={mobileFiltersOpen}
              aria-controls="catalog-filters-body"
              onClick={() => setMobileFiltersOpen((prev) => !prev)}
            >
              <span className="mobile-filter-toggle-left">
                <IconFilter size={15} />
                <span>Фильтры</span>
                {activeFiltersCount > 0 && (
                  <span className="mobile-filter-badge tabular">{activeFiltersCount}</span>
                )}
              </span>
              <span className="mobile-filter-state">
                {mobileFiltersOpen ? 'Скрыть' : 'Показать'}
              </span>
            </button>
            {hasActiveFilters && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={handleReset}>
                <IconClose size={14} />
                <span>Сбросить</span>
              </button>
            )}
          </div>

          <div
            id="catalog-filters-body"
            className={`filter-panel-body ${mobileFiltersOpen ? 'filter-panel-body-open' : ''}`}
          >
            <form className="filter-row" onSubmit={handleFormSubmit}>
            <div className="filter-group filter-group-search">
              <label htmlFor="problem-search">Поиск по ID или названию</label>
              <div className="input-icon-wrap">
                <input
                  id="problem-search"
                  type="text"
                  placeholder="Например, 4A, 158A или арбуз..."
                  className="input input-compact input-with-icon"
                  value={draftSearch}
                  onChange={(e) => setDraftSearch(e.target.value)}
                />
              </div>
            </div>

            <div className="filter-group">
              <label htmlFor="rating-min">Рейтинг от</label>
              <input
                id="rating-min"
                type="number"
                min="800"
                max="3500"
                step="100"
                placeholder="800"
                className="input input-compact"
                value={draftMin}
                onChange={(e) => setDraftMin(e.target.value)}
              />
            </div>

            <div className="filter-group">
              <label htmlFor="rating-max">Рейтинг до</label>
              <input
                id="rating-max"
                type="number"
                min="800"
                max="3500"
                step="100"
                placeholder="3500"
                className="input input-compact"
                value={draftMax}
                onChange={(e) => setDraftMax(e.target.value)}
              />
            </div>

            <div className="filter-group filter-group-grow">
              <label htmlFor="tag-select">Тема</label>
              <select
                id="tag-select"
                className="input input-compact"
                value={draftTag}
                onChange={(e) => {
                  const val = e.target.value;
                  setDraftTag(val);
                  applyFilters(draftMin, draftMax, val);
                }}
              >
                <option value="">Все темы</option>
                {ALL_TAGS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div className="filter-buttons">
              <button type="submit" className="btn btn-secondary">
                <IconFilter size={15} />
                <span>Найти</span>
              </button>
              {hasActiveFilters && (
                <button type="button" className="btn btn-ghost" onClick={handleReset}>
                  <IconClose size={15} />
                  <span>Сбросить</span>
                </button>
              )}
            </div>
          </form>

          <div className="preset-bar">
            <span className="preset-label">Сложность:</span>
            <div className="chip-list">
              {RATING_PRESETS.map((preset) => {
                const isActive =
                  query.ratingMin === preset.min && query.ratingMax === preset.max;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    className={`filter-chip ${isActive ? 'filter-chip-active' : ''}`}
                    onClick={() => handlePresetClick(preset)}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            {user && (
              <div className="status-filter-wrap">
                <span className="preset-label">Статус:</span>
                <div className="chip-list">
                  {STATUS_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className={`filter-chip ${query.solveStatus === opt.id ? 'filter-chip-active' : ''}`}
                      onClick={() => handleStatusChange(opt.id)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

            <div className="preset-bar">
              <span className="preset-label">Популярные темы:</span>
              <div className="chip-list">
                {POPULAR_TAGS.map((tagName) => (
                  <button
                    key={tagName}
                    type="button"
                    className={`filter-chip ${query.tag === tagName ? 'filter-chip-active' : ''}`}
                    onClick={() => handleTagToggle(tagName)}
                  >
                    {tagName}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {(validationError || randomError) && (
            <div className="alert-error" role="alert">
              <IconAlert size={16} />
              <span>{validationError || randomError}</span>
            </div>
          )}
        </section>

        {/* ===== PROBLEMS TABLE ===== */}
        <section className="catalog-card" aria-label="Список задач">
          {fetchState.error ? (
            <div className="catalog-empty">
              <div className="catalog-empty-icon">
                <IconAlert size={22} />
              </div>
              <h3>Не удалось загрузить задачи</h3>
              <p>{fetchState.error}</p>
              <button type="button" className="btn btn-secondary" onClick={handleRetry}>
                <IconRefresh size={15} />
                <span>Повторить</span>
              </button>
            </div>
          ) : isLoading ? (
            <div className="skeleton-list" aria-busy="true" aria-label="Загрузка списка задач">
              {Array.from({ length: 8 }).map((_, idx) => (
                <div key={idx} className="skeleton-row">
                  <span className="skeleton-block skeleton-id" />
                  <span className="skeleton-block skeleton-title" />
                  <span className="skeleton-block skeleton-rating" />
                </div>
              ))}
            </div>
          ) : fetchState.problems.length === 0 ? (
            <div className="catalog-empty">
              <h3>Задач по этим фильтрам не найдено</h3>
              <p>Попробуй расширить диапазон рейтинга или выбрать другую тему.</p>
              {hasActiveFilters && (
                <button type="button" className="btn btn-secondary" onClick={handleReset}>
                  Сбросить фильтры
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="problems-table-head">
                <span>ID</span>
                <span>Задача</span>
                <span>Темы</span>
                <span className="col-center">Рейтинг</span>
                <span className="col-center">Тесты</span>
                <span />
              </div>

              <div className="problems-list">
                {fetchState.problems.map((problem) => {
                  const title = problem.name_ru || problem.name_en;
                  const showSubEn = problem.name_ru && problem.name_en && problem.name_ru !== problem.name_en;
                  const visibleTags = (problem.tags_ru || []).slice(0, 3);
                  const hiddenTagsCount = Math.max(0, (problem.tags_ru || []).length - 3);
                  const isSolved = solvedSet?.has(problem.cf_id);

                  return (
                    <div
                      key={problem.cf_id}
                      className={`problem-row ${isSolved ? 'problem-row-solved' : ''}`}
                      onClick={(e) => {
                        if (e.target.closest('button')) return;
                        onSelectProblem(problem);
                      }}
                    >
                      <button
                        type="button"
                        className="problem-cf-id problem-link-btn"
                        onClick={() => onSelectProblem(problem)}
                      >
                        <span
                          className={`solved-slot ${isSolved ? 'solved-dot' : ''}`}
                          title={isSolved ? 'Задача решена' : undefined}
                          aria-hidden={isSolved ? undefined : 'true'}
                        >
                          {isSolved ? <IconCheckCircle size={14} /> : null}
                        </span>
                        <span>{problem.cf_id}</span>
                      </button>

                      <button
                        type="button"
                        className="problem-name-cell problem-link-btn"
                        onClick={() => onSelectProblem(problem)}
                      >
                        <span className="problem-name-ru">{title}</span>
                        {showSubEn && <span className="problem-name-en">{problem.name_en}</span>}
                      </button>

                      <div className="problem-tags-cell">
                        {visibleTags.map((t) => (
                          <button
                            key={t}
                            type="button"
                            className={`tag-pill ${query.tag === t ? 'tag-pill-active' : ''}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleTagToggle(t);
                            }}
                          >
                            {t}
                          </button>
                        ))}
                        {hiddenTagsCount > 0 && (
                          <span className="tag-pill tag-pill-more">+{hiddenTagsCount}</span>
                        )}
                      </div>

                      <div className="col-center">
                        <span className={`rating-badge ${getRatingTier(problem.rating)}`}>
                          {problem.rating ?? '—'}
                        </span>
                      </div>

                      <span className="problem-tests col-center">{problem.tests_count}</span>

                      <span className="problem-open-arrow" aria-hidden="true">
                        <IconArrowRight size={15} />
                      </span>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>

        {/* ===== PAGINATION ===== */}
        {!isLoading && !fetchState.error && fetchState.total > 0 && (
          <nav className="pagination-bar" aria-label="Пагинация каталога">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => handlePageChange(query.page - 1)}
              disabled={query.page <= 1}
            >
              <IconChevronLeft size={16} />
              <span>Назад</span>
            </button>

            <span className="pagination-info">
              Страница <strong>{query.page}</strong> из <strong>{totalPages}</strong>
            </span>

            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => handlePageChange(query.page + 1)}
              disabled={query.page >= totalPages}
            >
              <span>Вперёд</span>
              <IconChevronRight size={16} />
            </button>
          </nav>
        )}
      </div>
    </main>
  );
}
