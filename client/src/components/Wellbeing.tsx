/**
 * Wellbeing Component
 * Requirements: 5.1, 5.4, 6.1, 6.2 - Assessment, content library, history
 */

import React, { useState, useEffect, useCallback } from 'react';
import { Icon } from './Icon';
import { useI18n } from '@/hooks';
import { apiClient, ApiError } from '@/services/api-client';
import { useAuthStore } from '@/store/auth';

interface AssessmentQuestion {
  id: string;
  text: string;
  category: 'stress' | 'anxiety' | 'burnout';
}

interface AssessmentResult {
  id: string;
  date: Date;
  scores: {
    stress: number;
    anxiety: number;
    burnout: number;
  };
  riskLevel: 'low' | 'moderate' | 'high';
}

interface WellnessContent {
  id: string;
  type: 'meditation' | 'exercise' | 'article' | 'video';
  title: string;
  description: string;
  duration: number;
  category: string;
}

// Server returns slightly different shape — normalize on the way in.
interface ServerWellnessContent {
  _id?: string;
  id?: string;
  type: WellnessContent['type'];
  title: string;
  description?: string;
  durationMinutes?: number;
  duration?: number;
  category: string;
}

interface ServerActivityCompletion {
  _id?: string;
  id?: string;
  completedAt: string | Date;
  contentId?: { title?: string; type?: WellnessContent['type']; category?: string };
  rating?: number;
  duration?: number;
}

const FALLBACK_CONTENT: WellnessContent[] = [
  { id: '1', type: 'meditation', title: 'Stress Relief Meditation', description: 'A calming 10-minute guided meditation', duration: 10, category: 'stress' },
  { id: '2', type: 'exercise', title: 'Morning Stretch Routine', description: 'Simple stretches to start your day', duration: 15, category: 'physical' },
  { id: '3', type: 'article', title: 'Managing Homesickness', description: 'Tips for staying connected with family', duration: 5, category: 'emotional' },
  { id: '4', type: 'video', title: 'Breathing Exercises', description: 'Learn calming breathing techniques', duration: 8, category: 'anxiety' },
];

interface WellbeingProps {
  userId: string;
}

const SAMPLE_QUESTIONS: AssessmentQuestion[] = [
  { id: '1', text: 'How often do you feel overwhelmed by your workload?', category: 'stress' },
  { id: '2', text: 'Do you have trouble sleeping due to work concerns?', category: 'anxiety' },
  { id: '3', text: 'How often do you feel emotionally drained?', category: 'burnout' },
  { id: '4', text: 'Do you feel supported by your employer?', category: 'stress' },
  { id: '5', text: 'How often do you feel homesick?', category: 'anxiety' },
];

type Tab = 'assessment' | 'content' | 'history';

interface TabItem {
  id: Tab;
  icon: string;
  label: string;
}

const TABS: TabItem[] = [
  { id: 'assessment', icon: 'psychology', label: 'Self-Assessment' },
  { id: 'content', icon: 'local_library', label: 'Wellness Library' },
  { id: 'history', icon: 'history', label: 'History' },
];

const Wellbeing: React.FC<WellbeingProps> = ({ userId: _userId }) => {
  const { t } = useI18n();
  const isAuthenticated = useAuthStore((state) => !!state.accessToken);
  const [activeTab, setActiveTab] = useState<Tab>('assessment');
  const [assessmentAnswers, setAssessmentAnswers] = useState<Record<string, number>>({});
  const [assessmentHistory, setAssessmentHistory] = useState<AssessmentResult[]>([]);
  const [wellnessContent, setWellnessContent] = useState<WellnessContent[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [contentLoading, setContentLoading] = useState(true);
  const [contentError, setContentError] = useState<string | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const [currentResult, setCurrentResult] = useState<AssessmentResult | null>(null);

  const normalizeContent = (c: ServerWellnessContent): WellnessContent => ({
    id: c.id ?? c._id ?? crypto.randomUUID(),
    type: c.type,
    title: c.title,
    description: c.description ?? '',
    duration: c.durationMinutes ?? c.duration ?? 0,
    category: c.category,
  });

  const loadContent = useCallback(async (signal?: AbortSignal) => {
    setContentLoading(true);
    setContentError(null);
    try {
      if (!isAuthenticated) {
        setWellnessContent(FALLBACK_CONTENT);
        return;
      }
      const data = await apiClient.get<{ content: ServerWellnessContent[] }>(
        '/wellness/content',
        { pageSize: 20 },
        signal
      );
      setWellnessContent((data.content ?? []).map(normalizeContent));
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setContentError(err instanceof ApiError ? err.message : 'Could not load wellness content.');
      // Fall back to local sample so the UI still has something to show
      setWellnessContent(FALLBACK_CONTENT);
    } finally {
      setContentLoading(false);
    }
  }, [isAuthenticated]);

  const loadHistory = useCallback(async (signal?: AbortSignal) => {
    if (!isAuthenticated) return;
    setHistoryLoading(true);
    try {
      const data = await apiClient.get<{ history: ServerActivityCompletion[] }>(
        '/wellness/activity/history',
        { limit: 20 },
        signal
      );
      const mapped: AssessmentResult[] = (data.history ?? []).map((entry) => ({
        id: entry.id ?? entry._id ?? crypto.randomUUID(),
        date: new Date(entry.completedAt),
        scores: { stress: 0, anxiety: 0, burnout: 0 },
        // Surface the completion's rating as a coarse risk level proxy
        riskLevel: (entry.rating ?? 0) >= 4 ? 'low' : (entry.rating ?? 0) >= 3 ? 'moderate' : 'high',
      }));
      setAssessmentHistory(mapped);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      // Silent — history is non-critical
    } finally {
      setHistoryLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    const controller = new AbortController();
    void loadContent(controller.signal);
    return () => controller.abort();
  }, [loadContent]);

  useEffect(() => {
    if (activeTab !== 'history') return;
    const controller = new AbortController();
    void loadHistory(controller.signal);
    return () => controller.abort();
  }, [activeTab, loadHistory]);

  const handleAnswerChange = (questionId: string, value: number) => {
    setAssessmentAnswers({ ...assessmentAnswers, [questionId]: value });
  };

  const submitAssessment = async () => {
    setIsLoading(true);
    try {
      const scores = { stress: 0, anxiety: 0, burnout: 0 };
      let stressCount = 0, anxietyCount = 0, burnoutCount = 0;

      SAMPLE_QUESTIONS.forEach((q) => {
        const answer = assessmentAnswers[q.id] || 0;
        scores[q.category] += answer;
        if (q.category === 'stress') stressCount++;
        else if (q.category === 'anxiety') anxietyCount++;
        else burnoutCount++;
      });

      scores.stress = Math.round((scores.stress / (stressCount * 5)) * 100);
      scores.anxiety = Math.round((scores.anxiety / (anxietyCount * 5)) * 100);
      scores.burnout = Math.round((scores.burnout / (burnoutCount * 5)) * 100);

      const avgScore = (scores.stress + scores.anxiety + scores.burnout) / 3;
      const riskLevel: AssessmentResult['riskLevel'] =
        avgScore < 34 ? 'low' : avgScore < 67 ? 'moderate' : 'high';

      const result: AssessmentResult = {
        id: Date.now().toString(),
        date: new Date(),
        scores,
        riskLevel,
      };

      setCurrentResult(result);
      setShowResults(true);
      setAssessmentHistory([result, ...assessmentHistory]);
    } finally {
      setIsLoading(false);
    }
  };

  const resetAssessment = () => {
    setAssessmentAnswers({});
    setShowResults(false);
    setCurrentResult(null);
  };

  const getContentIcon = (type: WellnessContent['type']): string => {
    switch (type) {
      case 'meditation': return 'self_improvement';
      case 'exercise': return 'fitness_center';
      case 'article': return 'article';
      case 'video': return 'play_circle';
      default: return 'favorite';
    }
  };

  const handleStartContent = async (content: WellnessContent) => {
    if (!isAuthenticated) return;
    try {
      await apiClient.post(`/wellness/content/${content.id}/completions`, {
        duration: content.duration * 60, // server stores seconds
      });
      // Refresh history so the user sees the new entry
      if (activeTab === 'history') void loadHistory();
    } catch {
      // Non-blocking — let the user retry via the button
    }
  };

  const getRiskIcon = (level: AssessmentResult['riskLevel']): string => {
    switch (level) {
      case 'low': return 'sentiment_satisfied';
      case 'moderate': return 'sentiment_neutral';
      case 'high': return 'sentiment_very_dissatisfied';
    }
  };

  return (
    <div className="wellbeing">
      <div className="section-header">
        <Icon name="favorite" size="lg" className="section-icon" />
        <div>
          <h2>{t('wellbeing.title')}</h2>
          <p>{t('wellbeing.moodTracker')}</p>
        </div>
      </div>

      <div className="tab-nav">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`tab-btn ${activeTab === tab.id ? 'active' : ''}`}
            onClick={() => setActiveTab(tab.id)}
          >
            <Icon name={tab.icon} size="md" />
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      <div className="tab-content">
        {activeTab === 'assessment' && (
          <div className="assessment-section">
            {showResults && currentResult ? (
              <div className="assessment-results">
                <div className="results-header">
                  <Icon
                    name={getRiskIcon(currentResult.riskLevel)}
                    size="xl"
                    className={`risk-icon ${currentResult.riskLevel}`}
                  />
                  <div>
                    <h3>Your Results</h3>
                    <span className={`risk-badge ${currentResult.riskLevel}`}>
                      {currentResult.riskLevel.toUpperCase()} RISK
                    </span>
                  </div>
                </div>

                <div className="score-cards">
                  <div className="score-card">
                    <div className="score-header">
                      <Icon name="psychology" size="md" />
                      <span>Stress</span>
                    </div>
                    <div className="score-bar">
                      <div className="score-fill stress" style={{ width: `${currentResult.scores.stress}%` }} />
                    </div>
                    <span className="score-value">{currentResult.scores.stress}%</span>
                  </div>
                  <div className="score-card">
                    <div className="score-header">
                      <Icon name="mood_bad" size="md" />
                      <span>Anxiety</span>
                    </div>
                    <div className="score-bar">
                      <div className="score-fill anxiety" style={{ width: `${currentResult.scores.anxiety}%` }} />
                    </div>
                    <span className="score-value">{currentResult.scores.anxiety}%</span>
                  </div>
                  <div className="score-card">
                    <div className="score-header">
                      <Icon name="battery_alert" size="md" />
                      <span>Burnout</span>
                    </div>
                    <div className="score-bar">
                      <div className="score-fill burnout" style={{ width: `${currentResult.scores.burnout}%` }} />
                    </div>
                    <span className="score-value">{currentResult.scores.burnout}%</span>
                  </div>
                </div>

                <button className="btn btn-primary" onClick={resetAssessment}>
                  <Icon name="refresh" size="md" />
                  Take Another Assessment
                </button>
              </div>
            ) : (
              <div className="assessment-form">
                <div className="form-intro">
                  <Icon name="info" size="md" />
                  <p>Answer honestly on a scale of 1 (Never) to 5 (Always)</p>
                </div>

                {SAMPLE_QUESTIONS.map((question, index) => (
                  <div key={question.id} className="question-card">
                    <div className="question-number">{index + 1}</div>
                    <div className="question-content">
                      <p>{question.text}</p>
                      <div className="rating-scale">
                        {[1, 2, 3, 4, 5].map((value) => (
                          <button
                            key={value}
                            className={`rating-btn ${assessmentAnswers[question.id] === value ? 'selected' : ''}`}
                            onClick={() => handleAnswerChange(question.id, value)}
                          >
                            {value}
                          </button>
                        ))}
                      </div>
                      <div className="scale-labels">
                        <span>Never</span>
                        <span>Always</span>
                      </div>
                    </div>
                  </div>
                ))}

                <button
                  className="btn btn-primary submit-btn"
                  onClick={submitAssessment}
                  disabled={Object.keys(assessmentAnswers).length < SAMPLE_QUESTIONS.length || isLoading}
                >
                  <Icon name={isLoading ? 'sync' : 'check_circle'} size="md" spin={isLoading} />
                  {isLoading ? 'Processing...' : 'Submit Assessment'}
                </button>
              </div>
            )}
          </div>
        )}

        {activeTab === 'content' && (
          <div className="content-library">
            {contentLoading && wellnessContent.length === 0 ? (
              <div className="empty-state" role="status" aria-live="polite">
                <Icon name="sync" size="xl" spin />
                <p>Loading wellness content…</p>
              </div>
            ) : (
              <>
                {contentError && (
                  <div className="error-banner" role="alert">
                    <Icon name="warning" size="sm" />
                    <span>{contentError}</span>
                  </div>
                )}
                {wellnessContent.map((content) => (
                  <div key={content.id} className="content-card">
                    <div className="content-icon">
                      <Icon name={getContentIcon(content.type)} size="lg" />
                    </div>
                    <div className="content-info">
                      <h4>{content.title}</h4>
                      <p>{content.description}</p>
                      <div className="content-meta">
                        <Icon name="schedule" size="sm" />
                        <span>{content.duration} min</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => handleStartContent(content)}
                    >
                      <Icon name="play_arrow" size="md" />
                      Start
                    </button>
                  </div>
                ))}
              </>
            )}
          </div>
        )}

        {activeTab === 'history' && (
          <div className="assessment-history">
            {historyLoading && assessmentHistory.length === 0 ? (
              <div className="empty-state" role="status" aria-live="polite">
                <Icon name="sync" size="xl" spin />
                <p>Loading history…</p>
              </div>
            ) : assessmentHistory.length === 0 ? (
              <div className="empty-state">
                <Icon name="timeline" size="xl" />
                <p>No assessment history yet.</p>
                <p className="hint">Complete your first assessment to track your wellbeing over time.</p>
              </div>
            ) : (
              assessmentHistory.map((result) => (
                <div key={result.id} className="history-card">
                  <div className="history-date">
                    <Icon name="calendar_today" size="md" />
                    {new Date(result.date).toLocaleDateString()}
                  </div>
                  <span className={`risk-badge ${result.riskLevel}`}>
                    {result.riskLevel}
                  </span>
                  <div className="history-scores">
                    <span>S: {result.scores.stress}%</span>
                    <span>A: {result.scores.anxiety}%</span>
                    <span>B: {result.scores.burnout}%</span>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default Wellbeing;
