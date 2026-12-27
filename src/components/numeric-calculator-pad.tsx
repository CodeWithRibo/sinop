import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useDesignSystem } from '@/components/design-system-provider';

type NumericCalculatorPadProps = {
  value: string;
  onChangeValue: (nextValue: string) => void;
  onDone: () => void;
};

type Operator = '+' | '-' | '*' | '/';

const OPERATOR_LABELS: Record<Operator, string> = {
  '+': '+',
  '-': '−',
  '*': '×',
  '/': '÷',
};

function sanitizeNumberString(raw: string): string {
  const num = Number(raw);
  if (!Number.isFinite(num)) return '';
  if (num < 0) return '0';
  const rounded = Math.round(num * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
}

function evaluate(left: number, op: Operator, right: number): number {
  switch (op) {
    case '+':
      return left + right;
    case '-':
      return left - right;
    case '*':
      return left * right;
    case '/':
      return right === 0 ? 0 : left / right;
  }
}

export function NumericCalculatorPad({
  value,
  onChangeValue,
  onDone,
}: NumericCalculatorPadProps) {
  const { tokens } = useDesignSystem();
  const [accumulator, setAccumulator] = useState<number | null>(null);
  const [pendingOp, setPendingOp] = useState<Operator | null>(null);
  const [waitingForOperand, setWaitingForOperand] = useState(false);

  const rawValue = value.replace(/,/g, '');
  const currentNum = Number(rawValue || '0');

  const appendDigit = (digit: string) => {
    if (waitingForOperand) {
      setWaitingForOperand(false);
      onChangeValue(digit === '.' ? '0.' : digit === '00' ? '0' : digit);
      return;
    }
    if (digit === '.') {
      if (rawValue.includes('.')) return;
      onChangeValue(rawValue ? `${rawValue}.` : '0.');
      return;
    }
    const decimalIndex = rawValue.indexOf('.');
    if (decimalIndex !== -1 && rawValue.length - decimalIndex - 1 >= 2) {
      return;
    }
    if (rawValue === '0' && digit !== '.') {
      onChangeValue(digit === '00' ? '0' : digit);
      return;
    }
    const next = `${rawValue}${digit}`;
    if (decimalIndex !== -1) {
      const [intPart, fracPart] = next.split('.');
      onChangeValue(`${intPart}.${fracPart.slice(0, 2)}`);
      return;
    }
    onChangeValue(next);
  };

  const handleBackspace = () => {
    if (waitingForOperand) {
      setWaitingForOperand(false);
      return;
    }
    if (rawValue.length <= 1) {
      onChangeValue('');
      return;
    }
    onChangeValue(rawValue.slice(0, -1));
  };

  const handleClear = () => {
    setAccumulator(null);
    setPendingOp(null);
    setWaitingForOperand(false);
    onChangeValue('');
  };

  const handleOperator = (op: Operator) => {
    if (accumulator !== null && pendingOp && !waitingForOperand) {
      const result = evaluate(accumulator, pendingOp, currentNum);
      setAccumulator(result);
      onChangeValue(sanitizeNumberString(String(result)));
    } else {
      setAccumulator(currentNum);
    }
    setPendingOp(op);
    setWaitingForOperand(true);
  };

  const handleEquals = () => {
    if (accumulator === null || !pendingOp) return;
    const result = evaluate(accumulator, pendingOp, currentNum);
    setAccumulator(null);
    setPendingOp(null);
    setWaitingForOperand(false);
    onChangeValue(sanitizeNumberString(String(result)));
  };

  const keyBg = tokens.bgElevated;
  const opBg = tokens.bgCard;
  const textPrimary = tokens.textPrimary;
  const textMuted = tokens.textMuted;

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: tokens.bgApp, borderTopColor: tokens.border },
      ]}>
      {pendingOp && accumulator !== null ? (
        <Text style={[styles.expressionPreview, { color: textMuted }]}>
          {sanitizeNumberString(String(accumulator))} {OPERATOR_LABELS[pendingOp]}{' '}
          {waitingForOperand ? '' : rawValue || '0'}
        </Text>
      ) : null}

      <View style={styles.row}>
        <CalcKey label="C" onPress={handleClear} bg={opBg} color={tokens.statusExpense} border={tokens.border} />
        <CalcKey label="÷" onPress={() => handleOperator('/')} bg={opBg} color={textPrimary} border={tokens.border} active={pendingOp === '/'} />
        <CalcKey label="×" onPress={() => handleOperator('*')} bg={opBg} color={textPrimary} border={tokens.border} active={pendingOp === '*'} />
        <CalcKey label="⌫" onPress={handleBackspace} bg={opBg} color={textPrimary} border={tokens.border} />
      </View>

      <View style={styles.row}>
        <CalcKey label="7" onPress={() => appendDigit('7')} bg={keyBg} color={textPrimary} border={tokens.border} />
        <CalcKey label="8" onPress={() => appendDigit('8')} bg={keyBg} color={textPrimary} border={tokens.border} />
        <CalcKey label="9" onPress={() => appendDigit('9')} bg={keyBg} color={textPrimary} border={tokens.border} />
        <CalcKey label="−" onPress={() => handleOperator('-')} bg={opBg} color={textPrimary} border={tokens.border} active={pendingOp === '-'} />
      </View>

      <View style={styles.row}>
        <CalcKey label="4" onPress={() => appendDigit('4')} bg={keyBg} color={textPrimary} border={tokens.border} />
        <CalcKey label="5" onPress={() => appendDigit('5')} bg={keyBg} color={textPrimary} border={tokens.border} />
        <CalcKey label="6" onPress={() => appendDigit('6')} bg={keyBg} color={textPrimary} border={tokens.border} />
        <CalcKey label="+" onPress={() => handleOperator('+')} bg={opBg} color={textPrimary} border={tokens.border} active={pendingOp === '+'} />
      </View>

      <View style={styles.row}>
        <CalcKey label="1" onPress={() => appendDigit('1')} bg={keyBg} color={textPrimary} border={tokens.border} />
        <CalcKey label="2" onPress={() => appendDigit('2')} bg={keyBg} color={textPrimary} border={tokens.border} />
        <CalcKey label="3" onPress={() => appendDigit('3')} bg={keyBg} color={textPrimary} border={tokens.border} />
        <CalcKey
          label={pendingOp ? '=' : 'Done'}
          onPress={pendingOp ? handleEquals : onDone}
          bg={tokens.accentPrimary}
          color={tokens.bgApp}
          border={tokens.accentPrimary}
        />
      </View>

      <View style={styles.row}>
        <CalcKey label="00" onPress={() => appendDigit('00')} bg={keyBg} color={textPrimary} border={tokens.border} />
        <CalcKey label="0" onPress={() => appendDigit('0')} bg={keyBg} color={textPrimary} border={tokens.border} />
        <CalcKey label="." onPress={() => appendDigit('.')} bg={keyBg} color={textPrimary} border={tokens.border} />
        <CalcKey label="Done" onPress={onDone} bg={opBg} color={tokens.accentPrimary} border={tokens.border} />
      </View>
    </View>
  );
}

function CalcKey({
  label,
  onPress,
  bg,
  color,
  border,
  active = false,
}: {
  label: string;
  onPress: () => void;
  bg: string;
  color: string;
  border: string;
  active?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.key,
        {
          backgroundColor: bg,
          borderColor: active ? color : border,
          opacity: pressed ? 0.7 : 1,
        },
      ]}>
      <Text style={[styles.keyText, { color }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: 10,
    gap: 6,
  },
  expressionPreview: {
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'right',
    paddingHorizontal: 4,
    marginBottom: 2,
  },
  row: {
    flexDirection: 'row',
    gap: 6,
  },
  key: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyText: {
    fontSize: 16,
    fontWeight: '700',
  },
});
