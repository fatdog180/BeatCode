/* BeatScript runtime. int64_t intermediates make all pairs of int32 operands safe. */
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
static int bpm = 120, beat, mask, notes, steps, prints, started;
static void fail(int line, const char *why){
    fprintf(stderr, "%d %s\n", line, why);
    exit(1);
}
static int64_t index_of(int64_t i, int size, int line){
    if(i < 0 || i >= size) fail(line,"array index out of bounds");
    return i;
}
static int64_t checked(int64_t x, int line){
    if(x < INT32_MIN || x > INT32_MAX) fail(line,"int32 overflow");
    return x;
}
static int64_t read_value(int line){
    char word[32], *end;
    if(scanf("%31s", word)!=1) fail(line,"missing input");
    long long x = strtoll(word, &end, 10);
    if(*end || end==word) fail(line,"invalid integer");
    return checked(x,line);
}
static int64_t contains(int64_t x, int64_t bits){
    return x>=1 && x<=8 && ((bits >> (x-1)) & 1);
}
static int64_t divide(int64_t a, int64_t b, int line){
    if(!b) fail(line,"division by zero");
    return checked(a/b,line);
}
static void tempo(int64_t n, int line){
    if(started || n<30 || n>300) fail(line,"tempo must be 30..300 before first hit/wait");
    bpm=(int)n;
}
static void advance(int64_t n, int line){
    if(n<0 || (beat+n)*60 > 180*bpm) fail(line,"negative wait or duration > 180s");
    started=1;
    if(n) mask=0;
    beat+=(int)n;
}
static void hit(int key, const char *sound, int line, int call){
    if((beat+1)*60 > 180*bpm) fail(line,"duration > 180s");
    int bit = key=='D'?1:2;
    if(mask & bit) fail(line,"duplicate key at same beat");
    if(++notes > 1024) fail(line,"more than 1024 notes");
    mask |= bit;
    started=1;
    printf("H %d %c %s %d %d\n",beat,key,sound,line,call);
}
static void output(int id, int64_t value, int line){
    if(++prints>256) fail(line,"too many print operations");
    printf("P %d %lld\n",id,(long long)value);
}
