export type RootStackParamList = {
  MainTabs: undefined;
  Record: undefined;
  NoteDetail: { noteId: string };
  TopicNotes: { topicId: string };
  Quiz: { quizId: string };
};

export type MainTabParamList = {
  Home: undefined;
  Calendar: undefined;
  Topics: undefined;
};
