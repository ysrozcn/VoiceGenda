import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Animated,
  useWindowDimensions,
} from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../constants/colors';
import { useApp } from '../context/AppContext';
import { RootStackParamList } from '../navigation/types';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;
type RouteProps = RouteProp<RootStackParamList, 'Quiz'>;

const QuizScreen: React.FC = () => {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp>();
  const route = useRoute<RouteProps>();
  const { quizId } = route.params;
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;

  const { state } = useApp();
  const quiz = state.quizzes.find((q) => q.id === quizId);

  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null);
  const [showResult, setShowResult] = useState(false);
  const [correctAnswers, setCorrectAnswers] = useState(0);
  const [answeredQuestions, setAnsweredQuestions] = useState<{
    [key: number]: { selected: number; isCorrect: boolean };
  }>({});

  if (!quiz) {
    return (
      <View style={styles.container}>
        <Text style={styles.errorText}>{t('quiz.notFound')}</Text>
      </View>
    );
  }

  const currentQuestion = quiz.questions[currentQuestionIndex];
  const isAnswered = answeredQuestions[currentQuestionIndex] !== undefined;
  const totalQuestions = quiz.questions.length;
  const progress = ((currentQuestionIndex + 1) / totalQuestions) * 100;

  const handleSelectAnswer = (answerIndex: number) => {
    if (isAnswered) return;

    setSelectedAnswer(answerIndex);
    const isCorrect = answerIndex === currentQuestion.correctAnswer;

    if (isCorrect) {
      setCorrectAnswers((prev) => prev + 1);
    }

    setAnsweredQuestions((prev) => ({
      ...prev,
      [currentQuestionIndex]: { selected: answerIndex, isCorrect },
    }));
  };

  const handleNext = () => {
    if (currentQuestionIndex < totalQuestions - 1) {
      setCurrentQuestionIndex((prev) => prev + 1);
      setSelectedAnswer(null);
    } else {
      setShowResult(true);
    }
  };

  const handlePrevious = () => {
    if (currentQuestionIndex > 0) {
      setCurrentQuestionIndex((prev) => prev - 1);
      const prevAnswer = answeredQuestions[currentQuestionIndex - 1];
      setSelectedAnswer(prevAnswer?.selected ?? null);
    }
  };

  const handleRestart = () => {
    setCurrentQuestionIndex(0);
    setSelectedAnswer(null);
    setShowResult(false);
    setCorrectAnswers(0);
    setAnsweredQuestions({});
  };

  const getOptionStyle = (optionIndex: number) => {
    const currentAnswer = answeredQuestions[currentQuestionIndex];

    if (!currentAnswer) {
      return selectedAnswer === optionIndex ? styles.optionSelected : {};
    }

    if (optionIndex === currentQuestion.correctAnswer) {
      return styles.optionCorrect;
    }

    if (currentAnswer.selected === optionIndex && !currentAnswer.isCorrect) {
      return styles.optionWrong;
    }

    return {};
  };

  const getOptionTextStyle = (optionIndex: number) => {
    const currentAnswer = answeredQuestions[currentQuestionIndex];

    if (!currentAnswer) {
      return selectedAnswer === optionIndex ? styles.optionTextSelected : {};
    }

    if (optionIndex === currentQuestion.correctAnswer) {
      return styles.optionTextCorrect;
    }

    if (currentAnswer.selected === optionIndex && !currentAnswer.isCorrect) {
      return styles.optionTextWrong;
    }

    return {};
  };

  // Result screen
  if (showResult) {
    const scorePercentage = (correctAnswers / totalQuestions) * 100;
    let resultIcon: keyof typeof Ionicons.glyphMap = 'trophy';
    let resultColor = Colors.success;
    let resultMessage = t('quiz.resultGreat');

    if (scorePercentage < 50) {
      resultIcon = 'book';
      resultColor = Colors.warning;
      resultMessage = t('quiz.resultStudyMore');
    } else if (scorePercentage < 70) {
      resultIcon = 'thumbs-up';
      resultColor = Colors.info;
      resultMessage = t('quiz.resultGood');
    } else if (scorePercentage < 90) {
      resultIcon = 'star';
      resultColor = Colors.accent;
      resultMessage = t('quiz.resultVeryGood');
    }

    return (
      <View style={styles.container}>
        <View style={[styles.resultContainer, isTablet && styles.resultContainerTablet]}>
          <View style={[styles.resultIconContainer, { backgroundColor: resultColor + '20' }]}>
            <Ionicons name={resultIcon} size={isTablet ? 72 : 56} color={resultColor} />
          </View>
          <Text style={[styles.resultMessage, isTablet && styles.resultMessageTablet]}>{resultMessage}</Text>
          <Text style={[styles.resultScore, isTablet && styles.resultScoreTablet]}>
            {correctAnswers} / {totalQuestions}
          </Text>
          <Text style={[styles.resultPercentage, isTablet && styles.resultPercentageTablet]}>
            %{Math.round(scorePercentage)} {t('quiz.correct')}
          </Text>

          <View style={[styles.resultActions, isTablet && styles.resultActionsTablet]}>
            <TouchableOpacity style={[styles.restartButton, isTablet && styles.restartButtonTablet]} onPress={handleRestart}>
              <Ionicons name="refresh" size={isTablet ? 22 : 18} color={Colors.textPrimary} style={{ marginRight: 8 }} />
              <Text style={[styles.restartButtonText, isTablet && styles.restartButtonTextTablet]}>{t('quiz.retry')}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.closeButton, isTablet && styles.closeButtonTablet]}
              onPress={() => navigation.goBack()}
            >
              <Ionicons name="close" size={isTablet ? 22 : 18} color={Colors.textSecondary} style={{ marginRight: 8 }} />
              <Text style={[styles.closeButtonText, isTablet && styles.closeButtonTextTablet]}>{t('quiz.close')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={[styles.header, isTablet && styles.headerTablet]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.headerCloseButton}>
          <Ionicons name="close" size={isTablet ? 28 : 24} color={Colors.textSecondary} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, isTablet && styles.headerTitleTablet]}>
          {currentQuestionIndex + 1} / {totalQuestions}
        </Text>
        <View style={{ width: isTablet ? 48 : 40 }} />
      </View>

      {/* Progress bar */}
      <View style={[styles.progressContainer, isTablet && styles.progressContainerTablet]}>
        <View style={[styles.progressBar, { width: `${progress}%` }]} />
      </View>

      <ScrollView style={[styles.content, isTablet && styles.contentTablet]} showsVerticalScrollIndicator={false}>
        {/* Question */}
        <Text style={[styles.question, isTablet && styles.questionTablet]}>{currentQuestion.question}</Text>

        {/* Options */}
        <View style={[styles.optionsContainer, isTablet && styles.optionsContainerTablet]}>
          {currentQuestion.options.map((option, index) => (
            <TouchableOpacity
              key={index}
              style={[styles.option, isTablet && styles.optionTablet, getOptionStyle(index)]}
              onPress={() => handleSelectAnswer(index)}
              activeOpacity={isAnswered ? 1 : 0.7}
            >
              <View style={[styles.optionLetter, isTablet && styles.optionLetterTablet]}>
                <Text style={[styles.optionLetterText, isTablet && styles.optionLetterTextTablet, getOptionTextStyle(index)]}>
                  {String.fromCharCode(65 + index)}
                </Text>
              </View>
              <Text style={[styles.optionText, isTablet && styles.optionTextTablet, getOptionTextStyle(index)]}>
                {option}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Explanation (after answering) */}
        {isAnswered && currentQuestion.explanation && (
          <View style={[styles.explanationContainer, isTablet && styles.explanationContainerTablet]}>
            <View style={styles.explanationTitleRow}>
              <Ionicons name="bulb" size={isTablet ? 20 : 16} color={Colors.accent} />
              <Text style={[styles.explanationTitle, isTablet && styles.explanationTitleTablet]}>{t('quiz.explanation')}</Text>
            </View>
            <Text style={[styles.explanationText, isTablet && styles.explanationTextTablet]}>{currentQuestion.explanation}</Text>
          </View>
        )}
      </ScrollView>

      {/* Navigation buttons */}
      <View style={[styles.navigationContainer, isTablet && styles.navigationContainerTablet]}>
        <TouchableOpacity
          style={[styles.navButton, isTablet && styles.navButtonTablet, currentQuestionIndex === 0 && styles.navButtonDisabled]}
          onPress={handlePrevious}
          disabled={currentQuestionIndex === 0}
        >
          <Ionicons name="arrow-back" size={isTablet ? 20 : 16} color={Colors.textSecondary} style={{ marginRight: 6 }} />
          <Text style={[styles.navButtonText, isTablet && styles.navButtonTextTablet]}>{t('quiz.previous')}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.nextButton, isTablet && styles.nextButtonTablet, !isAnswered && styles.nextButtonDisabled]}
          onPress={handleNext}
          disabled={!isAnswered}
        >
          <Text style={[styles.nextButtonText, isTablet && styles.nextButtonTextTablet]}>
            {currentQuestionIndex === totalQuestions - 1 ? t('quiz.finish') : t('quiz.next')}
          </Text>
          <Ionicons name={currentQuestionIndex === totalQuestions - 1 ? 'checkmark' : 'arrow-forward'} size={isTablet ? 20 : 16} color={Colors.textPrimary} style={{ marginLeft: 6 }} />
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 16,
  },
  headerTablet: {
    paddingHorizontal: 40,
    paddingTop: 70,
    paddingBottom: 20,
  },
  headerCloseButton: {
    padding: 4,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  headerTitleTablet: {
    fontSize: 20,
  },
  progressContainer: {
    height: 4,
    backgroundColor: Colors.backgroundSecondary,
    marginHorizontal: 20,
    borderRadius: 2,
    marginBottom: 20,
  },
  progressContainerTablet: {
    height: 6,
    marginHorizontal: 40,
    borderRadius: 3,
    marginBottom: 28,
  },
  progressBar: {
    height: '100%',
    backgroundColor: Colors.primary,
    borderRadius: 2,
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
  },
  contentTablet: {
    paddingHorizontal: 60,
    maxWidth: 900,
    alignSelf: 'center',
    width: '100%',
  },
  question: {
    fontSize: 20,
    fontWeight: '600',
    color: Colors.textPrimary,
    lineHeight: 30,
    marginBottom: 32,
  },
  questionTablet: {
    fontSize: 26,
    lineHeight: 38,
    marginBottom: 40,
  },
  optionsContainer: {
    gap: 12,
  },
  optionsContainerTablet: {
    gap: 16,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.backgroundSecondary,
    borderRadius: 16,
    padding: 16,
    borderWidth: 2,
    borderColor: Colors.border,
  },
  optionTablet: {
    padding: 20,
    borderRadius: 20,
  },
  optionSelected: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primary + '20',
  },
  optionCorrect: {
    borderColor: Colors.success,
    backgroundColor: Colors.success + '20',
  },
  optionWrong: {
    borderColor: Colors.error,
    backgroundColor: Colors.error + '20',
  },
  optionLetter: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.backgroundTertiary,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  optionLetterTablet: {
    width: 40,
    height: 40,
    borderRadius: 20,
    marginRight: 18,
  },
  optionLetterText: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  optionLetterTextTablet: {
    fontSize: 16,
  },
  optionTextSelected: {
    color: Colors.primary,
  },
  optionTextCorrect: {
    color: Colors.success,
  },
  optionTextWrong: {
    color: Colors.error,
  },
  optionText: {
    flex: 1,
    fontSize: 15,
    color: Colors.textPrimary,
    lineHeight: 22,
  },
  optionTextTablet: {
    fontSize: 18,
    lineHeight: 28,
  },
  explanationContainer: {
    marginTop: 24,
    backgroundColor: Colors.backgroundSecondary,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 24,
  },
  explanationContainerTablet: {
    marginTop: 32,
    padding: 24,
    borderRadius: 20,
    marginBottom: 32,
  },
  explanationTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  explanationTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.accent,
    marginLeft: 8,
  },
  explanationTitleTablet: {
    fontSize: 16,
    marginLeft: 10,
  },
  explanationText: {
    fontSize: 14,
    color: Colors.textSecondary,
    lineHeight: 22,
  },
  explanationTextTablet: {
    fontSize: 16,
    lineHeight: 26,
  },
  navigationContainer: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    paddingVertical: 20,
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  navigationContainerTablet: {
    paddingHorizontal: 60,
    paddingVertical: 28,
    gap: 16,
    maxWidth: 900,
    alignSelf: 'center',
    width: '100%',
  },
  navButton: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    paddingVertical: 16,
    borderRadius: 12,
    backgroundColor: Colors.backgroundSecondary,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  navButtonTablet: {
    paddingVertical: 18,
    borderRadius: 14,
  },
  navButtonDisabled: {
    opacity: 0.5,
  },
  navButtonText: {
    fontSize: 15,
    color: Colors.textSecondary,
  },
  navButtonTextTablet: {
    fontSize: 17,
  },
  nextButton: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    paddingVertical: 16,
    borderRadius: 12,
    backgroundColor: Colors.primary,
    alignItems: 'center',
  },
  nextButtonTablet: {
    paddingVertical: 18,
    borderRadius: 14,
  },
  nextButtonDisabled: {
    opacity: 0.5,
  },
  nextButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  nextButtonTextTablet: {
    fontSize: 17,
  },
  resultContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  resultContainerTablet: {
    paddingHorizontal: 80,
  },
  resultIconContainer: {
    width: 140,
    height: 140,
    borderRadius: 70,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 28,
  },
  resultMessage: {
    fontSize: 28,
    fontWeight: 'bold',
    color: Colors.textPrimary,
    marginBottom: 16,
    textAlign: 'center',
  },
  resultMessageTablet: {
    fontSize: 36,
    marginBottom: 20,
  },
  resultScore: {
    fontSize: 48,
    fontWeight: 'bold',
    color: Colors.primary,
    marginBottom: 8,
  },
  resultScoreTablet: {
    fontSize: 64,
    marginBottom: 12,
  },
  resultPercentage: {
    fontSize: 18,
    color: Colors.textSecondary,
    marginBottom: 40,
  },
  resultPercentageTablet: {
    fontSize: 22,
    marginBottom: 50,
  },
  resultActions: {
    width: '100%',
    gap: 12,
  },
  resultActionsTablet: {
    maxWidth: 400,
    gap: 16,
  },
  restartButton: {
    flexDirection: 'row',
    justifyContent: 'center',
    backgroundColor: Colors.primary,
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  restartButtonTablet: {
    paddingVertical: 18,
    borderRadius: 14,
  },
  restartButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  restartButtonTextTablet: {
    fontSize: 18,
  },
  closeButton: {
    flexDirection: 'row',
    justifyContent: 'center',
    backgroundColor: Colors.backgroundSecondary,
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  closeButtonTablet: {
    paddingVertical: 18,
    borderRadius: 14,
  },
  closeButtonText: {
    fontSize: 16,
    color: Colors.textSecondary,
  },
  closeButtonTextTablet: {
    fontSize: 18,
  },
  errorText: {
    color: Colors.error,
    fontSize: 16,
    textAlign: 'center',
    marginTop: 100,
  },
});

export default QuizScreen;
