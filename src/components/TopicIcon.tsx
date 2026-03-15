import React from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getTopicIconName } from '../constants/colors';

interface TopicIconProps {
  icon: string | undefined;
  size?: number;
  color?: string;
  style?: object;
}

export const TopicIcon: React.FC<TopicIconProps> = ({
  icon,
  size = 24,
  color = '#fff',
  style,
}) => {
  const name = getTopicIconName(icon) as keyof typeof Ionicons.glyphMap;
  return (
    <View style={style}>
      <Ionicons name={name} size={size} color={color} />
    </View>
  );
};
