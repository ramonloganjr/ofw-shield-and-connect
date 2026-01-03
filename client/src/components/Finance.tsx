/**
 * Finance Component
 * Requirements: 10.1, 11.1, 12.1 - Remittance comparison, budget tracker, savings
 */

import React, { useState, useEffect, useCallback } from 'react';
import { Icon } from './Icon';
import { useI18n } from '@/hooks';

interface RemittanceService {
  id: string;
  name: string;
  fee: number;
  exchangeRate: number;
  totalCost: number;
  recipientReceives: number;
  deliveryTime: string;
  rating: number;
}

interface Expense {
  id: string;
  amount: number;
  category: string;
  description: string;
  timestamp: Date;
}

interface SavingsGoal {
  id: string;
  name: string;
  targetAmount: number;
  currentAmount: number;
  deadline?: Date;
}

interface FinanceProps {
  userId: string;
}

type Tab = 'remittance' | 'budget' | 'savings';

interface TabItem {
  id: Tab;
  icon: string;
  label: string;
}

const TABS: TabItem[] = [
  { id: 'remittance', icon: 'currency_exchange', label: 'Remittance' },
  { id: 'budget', icon: 'receipt_long', label: 'Budget' },
  { id: 'savings', icon: 'savings', label: 'Savings' },
];

const EXPENSE_CATEGORIES = [
  { value: 'food', label: 'Food', icon: 'home' },
  { value: 'transport', label: 'Transport', icon: 'home' },
  { value: 'housing', label: 'Housing', icon: 'home' },
  { value: 'remittance', label: 'Remittance', icon: 'send' },
  { value: 'other', label: 'Other', icon: 'more_horiz' },
];

const Finance: React.FC<FinanceProps> = ({ userId: _userId }) => {
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState<Tab>('remittance');
  const [remittanceAmount, setRemittanceAmount] = useState<number>(1000);
  const [remittanceServices, setRemittanceServices] = useState<RemittanceService[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [savingsGoals, setSavingsGoals] = useState<SavingsGoal[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const [expenseForm, setExpenseForm] = useState({
    amount: '',
    category: '',
    description: '',
  });

  const [savingsForm, setSavingsForm] = useState({
    name: '',
    targetAmount: '',
  });

  const loadData = useCallback(async () => {
    setExpenses([]);
    setSavingsGoals([]);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const compareRemittance = async () => {
    setIsLoading(true);
    try {
      await new Promise(resolve => setTimeout(resolve, 500));
      setRemittanceServices([
        { id: '1', name: 'Western Union', fee: 150, exchangeRate: 55.5, totalCost: 150, recipientReceives: 47175, deliveryTime: '1-2 days', rating: 4.2 },
        { id: '2', name: 'Remitly', fee: 99, exchangeRate: 55.8, totalCost: 99, recipientReceives: 50271, deliveryTime: '1-3 days', rating: 4.5 },
        { id: '3', name: 'Wise', fee: 75, exchangeRate: 55.9, totalCost: 75, recipientReceives: 51707, deliveryTime: '1-2 days', rating: 4.7 },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const addExpense = async () => {
    if (!expenseForm.amount || !expenseForm.category) return;

    const expense: Expense = {
      id: Date.now().toString(),
      amount: parseFloat(expenseForm.amount),
      category: expenseForm.category,
      description: expenseForm.description,
      timestamp: new Date(),
    };

    setExpenses([expense, ...expenses]);
    setExpenseForm({ amount: '', category: '', description: '' });
  };

  const addSavingsGoal = async () => {
    if (!savingsForm.name || !savingsForm.targetAmount) return;

    const goal: SavingsGoal = {
      id: Date.now().toString(),
      name: savingsForm.name,
      targetAmount: parseFloat(savingsForm.targetAmount),
      currentAmount: 0,
    };

    setSavingsGoals([...savingsGoals, goal]);
    setSavingsForm({ name: '', targetAmount: '' });
  };

  const contributeToGoal = (goalId: string, amount: number) => {
    setSavingsGoals(
      savingsGoals.map((g) =>
        g.id === goalId ? { ...g, currentAmount: g.currentAmount + amount } : g
      )
    );
  };

  const getTotalExpenses = (): number => {
    return expenses.reduce((sum, e) => sum + e.amount, 0);
  };

  const getExpensesByCategory = (): Record<string, number> => {
    return expenses.reduce((acc, e) => {
      acc[e.category] = (acc[e.category] || 0) + e.amount;
      return acc;
    }, {} as Record<string, number>);
  };

  const getCategoryIcon = (category: string): string => {
    return EXPENSE_CATEGORIES.find(c => c.value === category)?.icon || 'receipt';
  };

  return (
    <div className="finance">
      <div className="section-header">
        <Icon name="account_balance_wallet" size="lg" className="section-icon" />
        <h2>{t('finance.title')}</h2>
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
        {activeTab === 'remittance' && (
          <div className="remittance-section">
            <div className="remittance-form">
              <div className="form-row">
                <div className="input-group">
                  <Icon name="attach_money" size="md" />
                  <input
                    id="remittance-amount"
                    type="number"
                    value={remittanceAmount}
                    onChange={(e) => setRemittanceAmount(parseInt(e.target.value) || 0)}
                    min="100"
                    placeholder="Amount"
                  />
                  <span className="currency">PHP</span>
                </div>
                <button type="button" className="btn btn-primary" onClick={compareRemittance} disabled={isLoading}>
                  <Icon name={isLoading ? 'sync' : 'compare_arrows'} size="md" spin={isLoading} />
                  {isLoading ? 'Comparing...' : 'Compare'}
                </button>
              </div>
            </div>

            {remittanceServices.length > 0 && (
              <div className="remittance-results">
                <h3>
                  <Icon name="leaderboard" size="md" />
                  Best Options
                </h3>
                {remittanceServices.map((service, index) => (
                  <div key={service.id} className={`service-card ${index === 0 ? 'best' : ''}`}>
                    {index === 0 && <span className="best-badge">BEST VALUE</span>}
                    <div className="service-header">
                      <h4>{service.name}</h4>
                      <div className="rating">
                        <Icon name="star" size="sm" />
                        <span>{service.rating}</span>
                      </div>
                    </div>
                    <div className="service-details">
                      <div className="detail">
                        <Icon name="payments" size="md" />
                        <div>
                          <span className="label">Fee</span>
                          <strong>₱{service.fee}</strong>
                        </div>
                      </div>
                      <div className="detail">
                        <Icon name="trending_up" size="md" />
                        <div>
                          <span className="label">Rate</span>
                          <strong>{service.exchangeRate}</strong>
                        </div>
                      </div>
                      <div className="detail highlight">
                        <Icon name="account_balance" size="md" />
                        <div>
                          <span className="label">Recipient Gets</span>
                          <strong>₱{service.recipientReceives.toLocaleString()}</strong>
                        </div>
                      </div>
                      <div className="detail">
                        <Icon name="schedule" size="md" />
                        <div>
                          <span className="label">Delivery</span>
                          <strong>{service.deliveryTime}</strong>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'budget' && (
          <div className="budget-section">
            <div className="expense-form">
              <h3>
                <Icon name="add_circle" size="md" />
                Add Expense
              </h3>
              <div className="form-grid">
                <div className="input-group">
                  <Icon name="attach_money" size="md" />
                  <input
                    type="number"
                    placeholder="Amount"
                    value={expenseForm.amount}
                    onChange={(e) => setExpenseForm({ ...expenseForm, amount: e.target.value })}
                  />
                </div>
                <select
                  value={expenseForm.category}
                  onChange={(e) => setExpenseForm({ ...expenseForm, category: e.target.value })}
                  className="category-select"
                  aria-label="Expense category"
                >
                  <option value="">Select Category</option>
                  {EXPENSE_CATEGORIES.map((cat) => (
                    <option key={cat.value} value={cat.value}>{cat.label}</option>
                  ))}
                </select>
                <div className="input-group full-width">
                  <Icon name="notes" size="md" />
                  <input
                    type="text"
                    placeholder="Description (optional)"
                    value={expenseForm.description}
                    onChange={(e) => setExpenseForm({ ...expenseForm, description: e.target.value })}
                  />
                </div>
                <button type="button" className="btn btn-primary" onClick={addExpense}>
                  <Icon name="add" size="md" />
                  Add Expense
                </button>
              </div>
            </div>

            <div className="expense-summary">
              <div className="summary-card">
                <Icon name="account_balance_wallet" size="lg" />
                <div>
                  <span className="label">This Month</span>
                  <strong className="amount">₱{getTotalExpenses().toLocaleString()}</strong>
                </div>
              </div>
              {Object.entries(getExpensesByCategory()).length > 0 && (
                <div className="category-breakdown">
                  {Object.entries(getExpensesByCategory()).map(([cat, amount]) => (
                    <div key={cat} className="category-item">
                      <Icon name={getCategoryIcon(cat)} size="md" />
                      <span className="category-name">{cat}</span>
                      <span className="category-amount">₱{(amount as number).toLocaleString()}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="expense-list">
              <h3>
                <Icon name="history" size="md" />
                Recent Expenses
              </h3>
              {expenses.length === 0 ? (
                <div className="empty-state small">
                  <Icon name="receipt_long" size="xl" />
                  <p>No expenses recorded yet.</p>
                </div>
              ) : (
                expenses.slice(0, 10).map((expense) => (
                  <div key={expense.id} className="expense-item">
                    <Icon name={getCategoryIcon(expense.category)} size="md" />
                    <div className="expense-info">
                      <span className="category">{expense.category}</span>
                      {expense.description && <span className="description">{expense.description}</span>}
                    </div>
                    <span className="amount">₱{expense.amount.toLocaleString()}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {activeTab === 'savings' && (
          <div className="savings-section">
            <div className="savings-form">
              <h3>
                <Icon name="flag" size="md" />
                Create Savings Goal
              </h3>
              <div className="form-grid">
                <div className="input-group">
                  <Icon name="edit" size="md" />
                  <input
                    type="text"
                    placeholder="Goal name"
                    value={savingsForm.name}
                    onChange={(e) => setSavingsForm({ ...savingsForm, name: e.target.value })}
                  />
                </div>
                <div className="input-group">
                  <Icon name="attach_money" size="md" />
                  <input
                    type="number"
                    placeholder="Target amount"
                    value={savingsForm.targetAmount}
                    onChange={(e) => setSavingsForm({ ...savingsForm, targetAmount: e.target.value })}
                  />
                </div>
                <button type="button" className="btn btn-primary" onClick={addSavingsGoal}>
                  <Icon name="add" size="md" />
                  Create Goal
                </button>
              </div>
            </div>

            <div className="savings-goals">
              <h3>
                <Icon name="emoji_events" size="md" />
                Your Goals
              </h3>
              {savingsGoals.length === 0 ? (
                <div className="empty-state">
                  <Icon name="savings" size="xl" />
                  <p>No savings goals yet.</p>
                  <p className="hint">Create one to start saving!</p>
                </div>
              ) : (
                savingsGoals.map((goal) => {
                  const progress = (goal.currentAmount / goal.targetAmount) * 100;
                  return (
                    <div key={goal.id} className="goal-card">
                      <div className="goal-header">
                        <h4>{goal.name}</h4>
                        <span className="progress-badge">{progress.toFixed(0)}%</span>
                      </div>
                      <div
                        className="progress-bar"
                        role="progressbar"
                        aria-valuenow={Math.round(Math.min(progress, 100))}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-label={`${goal.name} progress: ${progress.toFixed(0)}%`}
                      >
                        <div
                          className="progress-fill"
                          style={{ '--progress-width': `${Math.min(progress, 100)}%` } as React.CSSProperties}
                        />
                      </div>
                      <div className="goal-amounts">
                        <span className="current">₱{goal.currentAmount.toLocaleString()}</span>
                        <span className="target">of ₱{goal.targetAmount.toLocaleString()}</span>
                      </div>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => contributeToGoal(goal.id, 100)}
                      >
                        <Icon name="add" size="md" />
                        Add ₱100
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Finance;
